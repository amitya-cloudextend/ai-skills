// Tests for scripts/check-xavi-functions.mjs — built-in node:test, no dependencies.
//
//   node --test 'scripts/*.test.mjs'
//
// Every test runs the CLI as a child process in a temporary directory that holds a small
// Markdown "skill", a functions.json manifest and (optionally) an allowlist, so the tests
// exercise the real exit codes and output a maintainer or CI would see.

import { after, before, test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), 'check-xavi-functions.mjs');
const SKILL_FILE = 'plugins/demo/skills/demo/references/formulas.md';
const WARNING = 'There is no `XAVI.SPECTYPE` or `XAVI.SPECACCTTYPE` function';

let caseCounter = 0;
let tmpRoot;

before(() => {
  tmpRoot = mkdtempSync(join(tmpdir(), 'check-xavi-functions-'));
});

after(() => {
  rmSync(tmpRoot, { recursive: true, force: true });
});

// Creates an isolated fixture directory. `files` maps relative paths to contents; a value
// of `null` creates an empty directory instead of a file.
function fixture(files) {
  const dir = join(tmpRoot, `case-${++caseCounter}`);
  mkdirSync(dir, { recursive: true });
  for (const [path, contents] of Object.entries(files)) {
    const absolute = join(dir, path);
    if (contents === null) {
      mkdirSync(absolute, { recursive: true });
    } else {
      mkdirSync(dirname(absolute), { recursive: true });
      writeFileSync(absolute, contents);
    }
  }
  return dir;
}

function manifest(...names) {
  return JSON.stringify({ functions: names.map((name) => ({ id: name, name })) });
}

function run(cwd, ...args) {
  const result = spawnSync(process.execPath, [SCRIPT, ...args], { cwd, encoding: 'utf8' });
  return { code: result.status, stdout: result.stdout, stderr: result.stderr, all: result.stdout + result.stderr };
}

const RUNTIME = manifest('BALANCE', 'TYPEBALANCE', 'NETINCOME', 'CTA');

test('a referenced name the runtime does not ship -> exit 1 with file:line', () => {
  const dir = fixture({
    [SKILL_FILE]: 'Use `=XAVI.TYPEBALANCE("Income",C$9,C$9)` here.\nNever `=XAVI.BALNCE($A11,...)`.\n',
    'functions.json': RUNTIME,
  });
  const { code, stdout, stderr } = run(dir, '--functions', 'functions.json');
  assert.equal(code, 1);
  assert.match(stdout, /MISSING from runtime \(1\)/);
  assert.match(stdout, new RegExp(`XAVI\\.BALNCE  \\(${SKILL_FILE}:2\\)`));
  assert.match(stderr, /FAIL: 1 XAVI function name/);
});

test('in sync (prefixed names, trailing period, lower case, table and fence) -> exit 0', () => {
  const dir = fixture({
    [SKILL_FILE]: [
      '| XAVI.BALANCE | balance |',
      'Prose uses xavi.netincome.',
      '```',
      '=XAVI.TYPEBALANCE("Bank",,$B$10)',
      '```',
    ].join('\n'),
    'functions.json': RUNTIME,
  });
  const { code, stdout } = run(dir, '--functions', 'functions.json');
  assert.equal(code, 0, stdout);
  assert.match(stdout, /Referenced XAVI functions: 3/);
  assert.match(stdout, /MISSING from runtime \(0\)/);
  assert.match(stdout, /OK: every XAVI function/);
});

test('scoped allowlist entry covers the warning sentence -> exit 0 and reported as in use', () => {
  const dir = fixture({
    [SKILL_FILE]: `- ${WARNING}\n`,
    'functions.json': RUNTIME,
    'scripts/xavi-functions.allowlist': [
      '# comment line',
      `XAVI.SPECTYPE\t${SKILL_FILE}\t${WARNING}`,
      `SPECACCTTYPE\t${SKILL_FILE}\t${WARNING}`,
      '',
    ].join('\n'),
  });
  const { code, stdout } = run(dir, '--functions', 'functions.json');
  assert.equal(code, 0, stdout);
  assert.match(stdout, /Allowlisted exceptions in use \(2\)/);
  assert.match(stdout, new RegExp(`XAVI\\.SPECACCTTYPE  \\(${SKILL_FILE}:1\\)`));
  assert.match(stdout, new RegExp(`XAVI\\.SPECTYPE  \\(${SKILL_FILE}:1\\)`));
  assert.doesNotMatch(stdout, /no longer match anything/);
});

test('REGRESSION: allowlisted name used as a real call elsewhere -> exit 1 naming the call', () => {
  const otherFile = 'plugins/demo/skills/demo/references/templates-balance-sheet.md';
  const dir = fixture({
    [SKILL_FILE]: `- ${WARNING}\n`,
    [otherFile]: 'Row 12:\n`=XAVI.SPECTYPE($A12)`\n',
    'functions.json': RUNTIME,
    'scripts/xavi-functions.allowlist': `XAVI.SPECTYPE\t${SKILL_FILE}\t${WARNING}\nXAVI.SPECACCTTYPE\t${SKILL_FILE}\t${WARNING}\n`,
  });
  const { code, stdout } = run(dir, '--functions', 'functions.json');
  assert.equal(code, 1, stdout);
  // The warning line is still exempt …
  assert.match(stdout, new RegExp(`Allowlisted exceptions in use \\(2\\):[^]*XAVI\\.SPECTYPE  \\(${SKILL_FILE}:1\\)`));
  // … but the real call is reported with its own file:line.
  assert.match(stdout, new RegExp(`MISSING from runtime \\(1\\)[^]*XAVI\\.SPECTYPE  \\(${otherFile}:2\\)`));
});

test('allowlisted name in the right file but on a line without the required text -> exit 1', () => {
  const dir = fixture({
    [SKILL_FILE]: `- ${WARNING}\nLater: \`=XAVI.SPECTYPE("1")\`\n`,
    'functions.json': RUNTIME,
    'scripts/xavi-functions.allowlist': `XAVI.SPECTYPE\t${SKILL_FILE}\t${WARNING}\nXAVI.SPECACCTTYPE\t${SKILL_FILE}\t${WARNING}\n`,
  });
  const { code, stdout } = run(dir, '--functions', 'functions.json');
  assert.equal(code, 1, stdout);
  assert.match(stdout, new RegExp(`MISSING from runtime \\(1\\)[^]*XAVI\\.SPECTYPE  \\(${SKILL_FILE}:2\\)`));
});

test('bare NAME allowlist entry (old format) -> exit 2 with a clear message', () => {
  const dir = fixture({
    [SKILL_FILE]: 'XAVI.BALANCE\n',
    'functions.json': RUNTIME,
    'scripts/xavi-functions.allowlist': 'XAVI.SPECTYPE\n',
  });
  const { code, stderr } = run(dir, '--functions', 'functions.json');
  assert.equal(code, 2);
  assert.match(stderr, /allowlist:1: each allowlist entry must be NAME<TAB>relative\/file\/path<TAB>required text/);
  assert.match(stderr, /a bare name is no longer accepted/);
});

test('stale allowlist entries are reported (runtime gained the name / line no longer present)', () => {
  const dir = fixture({
    [SKILL_FILE]: 'Only `XAVI.BALANCE` here.\n',
    'functions.json': RUNTIME,
    'scripts/xavi-functions.allowlist': `XAVI.CTA\t${SKILL_FILE}\tsome text\nXAVI.SPECTYPE\t${SKILL_FILE}\t${WARNING}\n`,
  });
  const { code, stdout } = run(dir, '--functions', 'functions.json');
  assert.equal(code, 0, stdout);
  assert.match(stdout, /allowlist entries that no longer match anything \(2\)/);
  assert.match(stdout, /XAVI\.CTA  \(scripts\/xavi-functions\.allowlist:1/);
  assert.match(stdout, /XAVI\.SPECTYPE  \(scripts\/xavi-functions\.allowlist:2/);
});

test('missing, malformed, array-less and empty manifests -> exit 2', () => {
  const dir = fixture({
    [SKILL_FILE]: 'XAVI.BALANCE\n',
    'malformed.json': '{"functions": [',
    'no-array.json': '{"message": "Not Found"}',
    'empty.json': '{"functions": []}',
    'nameless.json': '{"functions": [{"description": "x"}]}',
  });
  for (const [file, pattern] of [
    ['does-not-exist.json', /Cannot read or parse functions\.json/],
    ['malformed.json', /Cannot read or parse functions\.json/],
    ['no-array.json', /has no "functions" array/],
    ['empty.json', /lists zero functions/],
    ['nameless.json', /neither "name" nor "id"/],
  ]) {
    const { code, stderr } = run(dir, '--functions', file);
    assert.equal(code, 2, `${file}: ${stderr}`);
    assert.match(stderr, pattern, file);
  }
});

test('no --functions and no XAVI_FUNCTIONS_JSON -> exit 2; env var is accepted', () => {
  const dir = fixture({ [SKILL_FILE]: 'XAVI.BALANCE\n', 'functions.json': RUNTIME });
  const none = spawnSync(process.execPath, [SCRIPT], { cwd: dir, encoding: 'utf8', env: { ...process.env, XAVI_FUNCTIONS_JSON: '' } });
  assert.equal(none.status, 2);
  assert.match(none.stderr, /No functions\.json given/);
  const env = spawnSync(process.execPath, [SCRIPT], { cwd: dir, encoding: 'utf8', env: { ...process.env, XAVI_FUNCTIONS_JSON: 'functions.json' } });
  assert.equal(env.status, 0, env.stdout + env.stderr);
});

test('a scan that finds zero Markdown files -> exit 2', () => {
  const dir = fixture({ 'plugins/empty': null, 'plugins/notes.txt': 'XAVI.BALANCE', 'functions.json': RUNTIME });
  const { code, stderr } = run(dir, '--functions', 'functions.json');
  assert.equal(code, 2);
  assert.match(stderr, /No markdown files found under plugins\//);
  const missingRoot = run(dir, '--functions', 'functions.json', '--root', 'nope');
  assert.equal(missingRoot.code, 2);
  assert.match(missingRoot.stderr, /--root nope does not exist/);
});

test('explicit --allowlist path that does not exist -> exit 2; absent default -> empty allowlist', () => {
  const dir = fixture({ [SKILL_FILE]: 'XAVI.BALANCE\n', 'functions.json': RUNTIME });
  const explicit = run(dir, '--functions', 'functions.json', '--allowlist', 'scripts/xavi-functions.alowlist');
  assert.equal(explicit.code, 2);
  assert.match(explicit.stderr, /xavi-functions\.alowlist does not exist \(given with --allowlist\)/);
  const implicit = run(dir, '--functions', 'functions.json');
  assert.equal(implicit.code, 0, implicit.stdout);
  assert.match(implicit.stdout, /Allowlist entries: 0/);
});

test('bare calls of runtime names count as used; bare words and unknown bare calls do not', () => {
  const dir = fixture({
    [SKILL_FILE]: [
      'RE excluded from TYPEBALANCE("Equity") and added back.', // bare call -> used
      'CTA captures residual translation.', // bare word, no "(" -> not recognised
      '`=BALNCE($A11)` is a typo nobody can catch without the prefix.', // unknown bare call -> ignored
      '`=XAVI.NETINCOME($B$10,$B$11)`',
    ].join('\n'),
    'functions.json': RUNTIME,
  });
  const { code, stdout } = run(dir, '--functions', 'functions.json');
  assert.equal(code, 0, stdout);
  assert.match(stdout, /Referenced XAVI functions: 2/);
  assert.match(stdout, /never references \(2\):\n  - XAVI\.BALANCE\n  - XAVI\.CTA/);
  assert.doesNotMatch(stdout, /BALNCE/);
});

test('--ci withholds the names of runtime functions the skill never references', () => {
  const dir = fixture({
    [SKILL_FILE]: '`=XAVI.BALANCE($A11)`\n',
    'functions.json': manifest('BALANCE', 'FUTUREPRIVATEFN', 'ANOTHERPRIVATEFN'),
  });
  const plain = run(dir, '--functions', 'functions.json');
  assert.equal(plain.code, 0, plain.stdout);
  assert.match(plain.stdout, /never references \(2\):\n  - XAVI\.ANOTHERPRIVATEFN\n  - XAVI\.FUTUREPRIVATEFN/);

  const ci = run(dir, '--functions', 'functions.json', '--ci');
  assert.equal(ci.code, 0, ci.stdout);
  assert.match(ci.stdout, /never references: 2 \(names withheld in --ci mode\)/);
  assert.doesNotMatch(ci.all, /PRIVATEFN/);
});

test('--ci still reports drift for names present in the skill', () => {
  const dir = fixture({
    [SKILL_FILE]: '`=XAVI.BALNCE($A11)`\n',
    'functions.json': manifest('BALANCE', 'FUTUREPRIVATEFN'),
  });
  const { code, stdout, all } = run(dir, '--functions', 'functions.json', '--ci');
  assert.equal(code, 1, stdout);
  assert.match(stdout, new RegExp(`XAVI\\.BALNCE  \\(${SKILL_FILE}:1\\)`));
  assert.doesNotMatch(all, /FUTUREPRIVATEFN/);
});

test('--help -> exit 0 and prints the options; unknown option -> exit 2', () => {
  const dir = fixture({});
  const help = run(dir, '--help');
  assert.equal(help.code, 0);
  assert.match(help.stdout, /Options/);
  assert.match(help.stdout, /--ci/);
  assert.match(help.stdout, /Allowlist format/);
  const unknown = run(dir, '--functions', 'x.json', '--bogus');
  assert.equal(unknown.code, 2);
  assert.match(unknown.stderr, /Unknown option: --bogus/);
});
