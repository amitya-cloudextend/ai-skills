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
│   ├── check-xavi-functions.mjs          # The check itself (Node 20, no dependencies)
│   └── xavi-functions.allowlist          # Deliberate exceptions, with reasons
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
fails when a referenced name is missing from that manifest. It also prints, for information,
the runtime functions the skill never mentions.

**Run it locally** (Node 20+, nothing to install) from the repository root, pointing at a
checkout of `client-apps`:

```bash
node scripts/check-xavi-functions.mjs --functions ../client-apps/etc/xlnf/src/functions.json
```

Exit `0` = in sync, `1` = drift (the output lists every missing name with `file:line`),
`2` = usage/input error. `--help` lists the options (`--root`, `--allowlist`, or the
`XAVI_FUNCTIONS_JSON` env var instead of `--functions`).

**Deliberate exceptions** go in `scripts/xavi-functions.allowlist`, one name per line with a
comment saying why (e.g. a reference that tells Claude a function does *not* exist). The check
reports an entry as stale once it is no longer needed.

**In CI** — `.github/workflows/xavi-function-check.yml` runs on every pull request, on push to
`main`, and on demand. It fetches `functions.json` from the `client-apps` default branch
through the GitHub API and fails with an explicit error if the token is absent or the fetch
is rejected.

- **Required secret:** `CLIENT_APPS_READ_TOKEN` — a GitHub fine-grained personal access token
  with **read-only `Contents`** permission on `cloudextend/client-apps` only, stored as an
  Actions repository secret on `cloudextend/ai-skills`.
- **Provisioned by:** DevOps. Request it from DevOps (Vamshi) and ask them to note the
  expiry so the token is rotated before it lapses; a lapsed token fails the check with an
  `HTTP 401` message, not silently.
- **Fork pull requests:** GitHub does not expose secrets to workflows triggered by PRs from
  forks, so the check fails with the "secret is not set" message on those. Open release PRs
  from a branch in `cloudextend/ai-skills`, or re-run the workflow on `main` after merge.

## Release checklist

Before bumping a plugin version and publishing:

1. **Function-name check** — run `node scripts/check-xavi-functions.mjs --functions …`
   against the current `client-apps` `functions.json` (or confirm the *XAVI function check*
   workflow is green on the PR). Fix drift in the skill content; only allowlist with a reason.
2. **Golden prompts** — run the golden prompt for every report template in
   `references/report-templates.md` and confirm each builds as documented (see XLAN-12023).
3. **Version bump** — bump `"version"` in the plugin's `plugin.json` (see "Updating" above);
   without it auto-synced installs never receive the change.
4. **CODEOWNERS review** — the PR needs approval from `@cloudextend/codeowners-core`
   (`.github/CODEOWNERS`); changes under `.github/` are owned by the same team.
5. **Publish** — merge to `main`. Marketplace and org-synced installs update automatically;
   Claude Code users run `claude plugin update extendinsights-netsuite@cloudextend`.

## Support

- Help Center: https://www.cloudextend.io/support/
- Email: cloudextend-support@celigo.com
