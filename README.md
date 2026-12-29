# CloudExtend AI Skills

Official Claude skills for CloudExtend products, distributed as a Claude plugin marketplace.

## Available plugins

One plugin per ExtendInsights connector — matching how the connectors are already sold as
separate products (ExtendInsights for NetSuite, for HubSpot, for Salesforce, etc.) at
[cloudextend.io/products](https://www.cloudextend.io/products/).

| Plugin | Connector | Contents |
| --- | --- | --- |
| `extendinsights-netsuite` | ExtendInsights for NetSuite (XAVI) | `xavi-report-builder` skill — see [docs](https://support.cloudextend.io/extendinsights/en/articles/16056782-xavi-report-builder-ai-powered-financial-reports-with-claude) |

Future connectors (HubSpot, Salesforce, Stripe, Chargebee, etc.) get their own plugin the same
way, e.g. `extendinsights-hubspot`, each versioned and installed independently.

## Install

**Individual users — Claude (web, Desktop, or Claude for Excel):**
1. Open **Settings → Customize → Plugins**.
2. Click **"+"** → **Add marketplace** → **Add from a repository**.
3. Enter `cloudextend/ai-skills`.
4. Install **extendinsights-netsuite**.

**Individual users — Claude Code / CLI:**
```bash
claude plugin marketplace add cloudextend/ai-skills
claude plugin install extendinsights-netsuite@cloudextend
```
Installs at user scope by default — available in all your sessions.

**Teams (Claude Team/Enterprise organizations):**
An organization owner adds this repository under
**Organization settings → Plugins → Add plugin → GitHub** with automatic
sync enabled. All members receive the plugin and its updates — no
individual installs needed.

## Updating
Bump `"version"` in the relevant `plugin.json` on every release you want users to receive.
How updates reach users depends on the surface:
- **Claude.ai, Desktop, and org-managed installs with auto-sync** — updates apply
  automatically shortly after the push; no user action needed.
- **Claude Code / CLI** — installed plugins are not upgraded by a marketplace refresh.
  Run:
```bash
  claude plugin update extendinsights-netsuite@cloudextend
```
  (or `claude plugin uninstall` + `install` on older CLI versions). Verify with
  `claude plugin list`.

## Repository structure

```
ai-skills/
├── .claude-plugin/
│   └── marketplace.json                  # Marketplace catalog — lists one plugin per connector
├── .github/
│   ├── CODEOWNERS                        # Review ownership (@cloudextend/codeowners-core)
│   └── workflows/
│       └── xavi-function-check.yml       # CI: skill XAVI.* names vs the FRE runtime
├── scripts/
│   ├── check-xavi-functions.mjs          # The check itself (Node 20+, no dependencies)
│   ├── check-xavi-functions.test.mjs     # Its tests (node --test, temp-dir fixtures)
│   └── xavi-functions.allowlist          # Scoped exceptions (name, file, line text), with reasons
└── plugins/
    └── extendinsights-netsuite/
        ├── .claude-plugin/
        │   └── plugin.json               # Plugin manifest (name, version, author, etc.)
        └── skills/
            └── xavi-report-builder/
                ├── SKILL.md               # Skill instructions Claude follows
                └── references/            # Supporting reference docs loaded on demand
```

**Grain of separation: one plugin per connector**, not per platform. `extendinsights-netsuite`
covers only the NetSuite/XAVI skill(s); a future `extendinsights-hubspot` plugin would cover
only HubSpot skills, and so on. This keeps versioning and installs scoped to what a given
customer actually uses — a NetSuite-only customer never has to install or update anything
related to HubSpot.

## Adding a new connector

1. Create `plugins/extendinsights-<connector>/.claude-plugin/plugin.json` (copy the NetSuite
   one as a template, update `name`, `description`, `keywords`).
2. Add the skill content under `plugins/extendinsights-<connector>/skills/<skill-name>/SKILL.md`.
3. Add a matching entry to the `plugins` array in `.claude-plugin/marketplace.json`.

## Adding a second skill to an existing connector plugin

Drop a new `<skill-name>/SKILL.md` (plus any `references/`) under
`plugins/<connector>/skills/`. Claude Code automatically picks up every skill directory under a
plugin's `skills/` folder — no manifest changes needed beyond bumping `version`.

## Renaming a plugin later

If a plugin's `name` ever needs to change after customers have already installed it, add a
top-level `renames` entry in `marketplace.json` mapping the old name to the new one (or to
`null` if removed) — otherwise existing installs break with a `plugin-not-found` error.
Renaming before first publish, as done here, avoids needing this.

## Validating changes before pushing

```bash
claude plugin validate .
```

Checks `marketplace.json` and every plugin's `plugin.json` / `SKILL.md` frontmatter for schema
errors, duplicate names, and path issues.

## CI: XAVI function-name check

The skill content must not reference a `XAVI.*` function the FRE runtime does not ship. The
runtime's manifest is `etc/xlnf/src/functions.json` in the private `cloudextend/client-apps`
repository; `scripts/check-xavi-functions.mjs` scans `plugins/**/*.md` for
`XAVI.<NAME>` identifiers (prose, backticks, tables, code fences — case-insensitive) and
fails when a referenced name is missing from that manifest. It also reports the runtime
functions the skill never references (see "Public logs" below for what CI prints).

**Bare names.** A call written without the prefix, such as `=BALANCE(` or
`TYPEBALANCE("Equity")`, is also counted as a use — but only when that name exists in the
runtime manifest, so it only improves the used/unused accounting. A bare call to a function
the runtime does *not* ship cannot be told apart from an Excel or JavaScript function and is
**not** detected; bare names without `(` (e.g. a list in prose) are not detected either.
Always write `XAVI.<NAME>` in skill content so the check can see it.

**Run it locally** (Node 20+, nothing to install) from the repository root, pointing at a
checkout of `client-apps`:

```bash
node scripts/check-xavi-functions.mjs --functions ../client-apps/etc/xlnf/src/functions.json
```

Exit `0` = in sync, `1` = drift (the output lists every missing name with `file:line`),
`2` = usage/input error — including a manifest that is missing, malformed or lists zero
functions, a scan that finds **no Markdown files**, and an explicitly passed `--allowlist`
path that does not exist. `--help` lists the options (`--root`, `--allowlist`, `--ci`, or
the `XAVI_FUNCTIONS_JSON` env var instead of `--functions`).

**Tests** live in `scripts/check-xavi-functions.test.mjs` (built-in `node:test`, fixtures are
created in a temporary directory at test time). Run them with:

```bash
node --test 'scripts/*.test.mjs'   # Node 22+; on Node 20 pass the file name instead of the glob
```

**Deliberate exceptions** go in `scripts/xavi-functions.allowlist`, one per line as
`NAME<TAB>relative/file/path.md<TAB>required text on the same line`, with a comment saying
why. An occurrence is exempt **only** in that file and only on a line containing that text —
for example the sentence in `references/formulas.md` that tells Claude a function does *not*
exist. The same name anywhere else, including a real `=XAVI.NAME(...)` call in a template,
still fails. A bare name with no file and text is rejected (exit `2`). The check reports an
entry as stale once the runtime gains the function or the named line no longer exists.

**Public logs (`--ci`).** This repository is public and the manifest is private, so the
workflow runs the checker with `--ci`: it prints only the *count* of runtime functions the
skill never references, never their names. Drift and allowlisted exceptions are still listed
in full, because those names are already in the public skill. Without `--ci` (local runs)
the unused names are listed.

**In CI** — `.github/workflows/xavi-function-check.yml` runs on every pull request, on push to
`main`, **weekly** (Mondays 06:00 UTC, so a function renamed or removed in `client-apps`
is caught even when this repository has no new commits), and on demand. It runs the tests
first (no secret needed), then fetches `functions.json` from the `client-apps` default
branch through the GitHub API (`curl --fail`, 10 s connect / 60 s total timeout, 3 retries;
the job has a 10-minute limit) and fails with an explicit error if the token is absent or the
fetch is rejected. Node 24; actions are pinned to commit SHAs.

- **Required secret:** `CLIENT_APPS_READ_TOKEN` — a GitHub fine-grained personal access token
  with **read-only `Contents`** permission on `cloudextend/client-apps` only, stored as an
  Actions repository secret on `cloudextend/ai-skills`.
- **Provisioned by:** DevOps. Request it from DevOps (Vamshi) and ask them to note the
  expiry so the token is rotated before it lapses; a lapsed token fails the check with an
  `HTTP 401` message, not silently.
- **Advisory until made required (unenforced today):** the `main` ruleset does not list this
  workflow as a required status check, so a red *Skill function names vs FRE runtime* check
  does **not** block merging — a reviewer has to notice it. Ask a repository administrator to
  add that check as a required status check on `main`; until then the release checklist
  below is the enforcement.
- **Fork pull requests:** GitHub does not expose secrets to workflows triggered by PRs from
  forks, so on those the tests run but the check itself stops at "secret is not set", and
  the PR shows **no** comparison against the runtime. Because merging to `main` *is*
  publication (see "Release checklist"), a release from a fork must have a **passing check
  recorded against the exact release revision and the current manifest before merge**,
  in one of two ways:
  1. push the release branch to a branch inside `cloudextend/ai-skills` (a maintainer with
     write access does this), which triggers the workflow with the secret; or
  2. a maintainer runs the checker locally against the fork's head commit with an authorised
     `client-apps` checkout or token and pastes the output (including the commit SHA) in the
     PR.
  The post-merge run on `main` is a follow-up confirmation only, not the gate.

## Release checklist

Before bumping a plugin version and publishing:

1. **Function-name check** — a passing check must be recorded against the **exact revision
   being merged** and the **current** `client-apps` manifest: either the *XAVI function
   check* workflow is green on that commit (branch inside `cloudextend/ai-skills`), or a
   maintainer ran `node scripts/check-xavi-functions.mjs --functions …` locally on that
   commit and pasted the output in the PR. Fix drift in the skill content; only allowlist
   with a scoped entry and a reason. Note the check is advisory until an administrator makes
   it a required status check on `main` (see above), so do not merge on a red or missing run.
2. **Golden prompts** — run the golden prompt for each of the **five report templates** the
   skill ships (one per `references/templates-*.md` file): Income Statement family (CFO
   Flash, YoY Comparison, Detailed IS), Balance Sheet & Trial Balance, Cash Flow Statement,
   Budget vs. Actual, and Subsidiary Comparison & Executive Dashboard. Run them in **Claude
   for Excel against a NetSuite sandbox account**. A run passes when the generated workbook
   matches the corresponding FRE template on three points: the XAVI functions used, the
   workbook structure (sheets, filter block, sections, rows), and every figure being backed by
   a formula rather than a typed value. Record the prompts used and the three results per
   template in the internal release ticket (the golden prompts are maintained there, not in
   this public repository).
3. **Version bump** — bump `"version"` in the plugin's `plugin.json` (see "Updating" above);
   without it auto-synced installs never receive the change. The version on `main` must be
   **strictly increasing**: at merge time the new version must be the next version above
   `main`'s current one (normally patch + 1), not above the version the PR branched from.
   When two release PRs are open at once, whichever merges **later** must rebase
   and re-bump above `main`'s version before merging; do not publish two different contents
   under the same number.
4. **CODEOWNERS review** — the PR needs approval from the code owners `.github/CODEOWNERS`
   assigns to the changed paths (the `.github/` directory is owned by
   `@cloudextend/codeowners-core`).
5. **Publish** — merge to `main`. Marketplace and org-synced installs update automatically;
   Claude Code users run `claude plugin update extendinsights-netsuite@cloudextend`.

## Support

- Help Center: https://www.cloudextend.io/support/
- Email: cloudextend-support@celigo.com
