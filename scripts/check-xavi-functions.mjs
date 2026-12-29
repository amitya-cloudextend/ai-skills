#!/usr/bin/env node
// Check that every XAVI.* function name the skill content references exists in the
// FRE runtime's function manifest (`etc/xlnf/src/functions.json` in cloudextend/client-apps).
//
// Dependency-free: Node 20+, no npm install. Run from the repository root:
//
//   node scripts/check-xavi-functions.mjs --functions /path/to/functions.json
//
// Options
//   --functions <path>   functions.json to compare against (or env XAVI_FUNCTIONS_JSON)
//   --root <dir>         directory to scan for *.md files      (default: plugins)
//   --allowlist <path>   deliberate exceptions, one per line   (default: scripts/xavi-functions.allowlist)
//   --help               print this help
//
// Exit codes
//   0  every referenced name exists in the runtime (or is allowlisted)
//   1  at least one referenced name is missing from the runtime
//   2  usage or input error (missing/invalid functions.json, unreadable root, ...)
//
// The scan is plain-text and format-agnostic: backticks, code fences, tables and prose are
// all searched the same way, so `XAVI.TYPEBALANCE(...)`, | XAVI.BUDGET | and "uses
// XAVI.NETINCOME." are all found. Names are compared case-insensitively but reported in
// the case found in the file.

import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

const XAVI_IDENTIFIER = /XAVI\.[A-Za-z_][A-Za-z0-9_.]*/gi;
const DEFAULT_ROOT = 'plugins';
const DEFAULT_ALLOWLIST = 'scripts/xavi-functions.allowlist';
const SKIP_DIRS = new Set(['.git', 'node_modules']);
const EXIT_OK = 0;
const EXIT_DRIFT = 1;
const EXIT_USAGE = 2;

// --help prints the comment block at the top of this file.
function printHelp() {
  const lines = [];
  for (const line of readFileSync(new URL(import.meta.url), 'utf8').split('\n').slice(1)) {
    if (!line.startsWith('//')) break;
    lines.push(line.replace(/^\/\/ ?/, ''));
  }
  console.log(lines.join('\n'));
}

function parseArgs(argv) {
  const args = { functions: process.env.XAVI_FUNCTIONS_JSON, root: DEFAULT_ROOT, allowlist: DEFAULT_ALLOWLIST };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    const next = () => {
      const value = argv[++i];
      if (value === undefined) fail(`Option ${arg} needs a value`);
      return value;
    };
    if (arg === '--help' || arg === '-h') {
      printHelp();
      process.exit(EXIT_OK);
    } else if (arg === '--functions') args.functions = next();
    else if (arg === '--root') args.root = next();
    else if (arg === '--allowlist') args.allowlist = next();
    else fail(`Unknown option: ${arg} (see --help)`);
  }
  if (!args.functions) {
    fail('No functions.json given. Pass --functions <path> or set XAVI_FUNCTIONS_JSON.');
  }
  return args;
}

function fail(message) {
  console.error(`check-xavi-functions: ${message}`);
  process.exit(EXIT_USAGE);
}

function walkMarkdown(dir, out = []) {
  let entries;
  try {
    entries = readdirSync(dir, { withFileTypes: true });
  } catch (err) {
    fail(`Cannot read directory ${dir}: ${err.message}`);
  }
  for (const entry of entries.sort((a, b) => a.name.localeCompare(b.name))) {
    if (SKIP_DIRS.has(entry.name)) continue;
    const path = join(dir, entry.name);
    if (entry.isDirectory()) walkMarkdown(path, out);
    else if (entry.isFile() && entry.name.toLowerCase().endsWith('.md')) out.push(path);
  }
  return out;
}

// Returns Map<UPPERCASE name, { display: string, locations: string[] }>
function collectReferences(files, rootDir) {
  const refs = new Map();
  for (const file of files) {
    const lines = readFileSync(file, 'utf8').split('\n');
    lines.forEach((line, index) => {
      for (const match of line.matchAll(XAVI_IDENTIFIER)) {
        // A sentence-ending period is not part of the name ("uses XAVI.NETINCOME.").
        const display = match[0].replace(/\.+$/, '');
        const key = display.toUpperCase();
        const entry = refs.get(key) ?? { display, locations: [] };
        entry.locations.push(`${relative(rootDir, file)}:${index + 1}`);
        refs.set(key, entry);
      }
    });
  }
  return refs;
}

// Returns Map<UPPERCASE name, display name> from the runtime manifest.
function loadRuntimeFunctions(path) {
  let manifest;
  try {
    manifest = JSON.parse(readFileSync(path, 'utf8'));
  } catch (err) {
    fail(`Cannot read or parse functions.json at ${path}: ${err.message}`);
  }
  if (!Array.isArray(manifest?.functions)) {
    fail(`${path} has no "functions" array — is it really etc/xlnf/src/functions.json?`);
  }
  const names = new Map();
  for (const fn of manifest.functions) {
    const name = typeof fn?.name === 'string' && fn.name ? fn.name : fn?.id;
    if (typeof name !== 'string' || !name) {
      fail(`${path}: a functions[] entry has neither "name" nor "id"`);
    }
    names.set(name.toUpperCase(), name);
  }
  if (names.size === 0) {
    fail(`${path} lists zero functions — refusing to compare against an empty runtime`);
  }
  return names;
}

// Returns Map<UPPERCASE name, display name>. Missing file => empty allowlist.
function loadAllowlist(path) {
  let text;
  try {
    text = readFileSync(path, 'utf8');
  } catch (err) {
    if (err.code === 'ENOENT') return new Map();
    fail(`Cannot read allowlist ${path}: ${err.message}`);
  }
  const names = new Map();
  for (const rawLine of text.split('\n')) {
    const line = rawLine.replace(/#.*$/, '').trim();
    if (!line) continue;
    const display = line.toUpperCase().startsWith('XAVI.') ? line : `XAVI.${line}`;
    names.set(display.toUpperCase(), display);
  }
  return names;
}

function formatList(items) {
  return items.length ? items.map((item) => `  - ${item}`).join('\n') : '  (none)';
}

function main() {
  const args = parseArgs(process.argv.slice(2));
  const rootDir = process.cwd();
  const scanRoot = resolve(rootDir, args.root);
  try {
    if (!statSync(scanRoot).isDirectory()) fail(`--root ${args.root} is not a directory`);
  } catch (err) {
    if (err.code === 'ENOENT') fail(`--root ${args.root} does not exist`);
    throw err;
  }

  const files = walkMarkdown(scanRoot);
  const references = collectReferences(files, rootDir);
  const runtime = loadRuntimeFunctions(resolve(rootDir, args.functions));
  const allowlist = loadAllowlist(resolve(rootDir, args.allowlist));

  // Reference/allowlist keys are "XAVI.NAME"; runtime keys are the bare "NAME".
  const bare = (key) => key.replace(/^XAVI\./, '');

  const missing = [];
  const allowlisted = [];
  for (const [key, ref] of [...references].sort(([a], [b]) => a.localeCompare(b))) {
    if (runtime.has(bare(key))) continue;
    if (allowlist.has(key)) allowlisted.push(ref);
    else missing.push(ref);
  }

  const referencedBareKeys = new Set([...references.keys()].map(bare));
  const unused = [...runtime]
    .filter(([key]) => !referencedBareKeys.has(key))
    .map(([, name]) => `XAVI.${name}`)
    .sort();

  // An allowlist entry is stale once the runtime gained the function or the skill dropped it.
  const staleAllowlist = [...allowlist]
    .filter(([key]) => runtime.has(bare(key)) || !references.has(key))
    .map(([, name]) => name)
    .sort();

  console.log(`Scanned ${files.length} markdown file(s) under ${args.root}/`);
  console.log(`Referenced XAVI functions: ${references.size}   Runtime functions: ${runtime.size}   Allowlisted: ${allowlist.size}`);
  console.log('');
  console.log(`MISSING from runtime (${missing.length}) — referenced by the skill but not in functions.json:`);
  console.log(formatList(missing.map((ref) => `${ref.display}  (${ref.locations.join(', ')})`)));
  console.log('');
  console.log(`Allowlisted exceptions in use (${allowlisted.length}):`);
  console.log(formatList(allowlisted.map((ref) => `${ref.display}  (${ref.locations.join(', ')})`)));
  console.log('');
  console.log(`INFO — runtime functions the skill never mentions (${unused.length}):`);
  console.log(formatList(unused));
  if (staleAllowlist.length) {
    console.log('');
    console.log(`INFO — allowlist entries that are no longer needed (${staleAllowlist.length}):`);
    console.log(formatList(staleAllowlist));
  }
  console.log('');

  if (missing.length) {
    console.error(`FAIL: ${missing.length} XAVI function name(s) referenced by the skill do not exist in the FRE runtime.`);
    console.error('Fix the skill content, or add a deliberate exception with a comment to ' + args.allowlist + '.');
    process.exit(EXIT_DRIFT);
  }
  console.log('OK: every XAVI function referenced by the skill exists in the FRE runtime.');
  process.exit(EXIT_OK);
}

main();
