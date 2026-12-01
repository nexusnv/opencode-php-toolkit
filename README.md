# opencode-php-toolkit

[![CI](https://github.com/nexusnv/opencode-php-toolkit/actions/workflows/ci.yml/badge.svg)](https://github.com/nexusnv/opencode-php-toolkit/actions/workflows/ci.yml)

Framework-agnostic PHP toolkit for OpenCode v2. Hard-to-miss defaults for PHP 8.1+ developers: review, static analysis, tests, security, modernize, composer, architecture, debug.

Laravel/Symfony specifics live in sibling repos (`opencode-laravel-toolkit`, `opencode-symfony-toolkit`). This package never assumes a framework — it detects and defers.

Built on the newest v2 plugin framework: `Plugin.define({ id, setup(ctx) })` + `ctx.skill/command/tool.transform` + `ctx.session.hook`. See https://opencode.ai/v2/docs/build/plugins.

## Install

Published package (after `npm publish`):

```jsonc
// opencode.jsonc
{
  "$schema": "https://opencode.ai/config.json",
  "plugins": ["opencode-php-toolkit@0.1.1"]
}
```

> The npm, tag and commit pins in this section point at the latest published
> release (`0.1.1`). Several features described below are not in that release:
> the pattern library and routing, `php_test`, `php_metrics`, `/php-toolkit-status`
> and the postinstall agent copy. On `0.1.1`, copy the four `agents/php-*.md`
> files from the package into `~/.config/opencode/agents/` manually. To try the
> current features, use the local path form or a build from this branch. The
> release checklist updates these pins.

> On install, the package copies the five `agents/php-*.md` files into
> `~/.config/opencode/agents/` as a convenience (see below). Existing files
> are never overwritten — a customized agent keeps its content across
> installs and upgrades; delete the file to get the bundled version back.
> Set `PHP_TOOLKIT_SKIP_AGENT_COPY=1` before installing to skip that copy;
> the rest of the plugin is unaffected.

From git (no npm publish needed — `dist/` is committed, so clones work
as-is; always run `npm run build` before committing):

```sh
# Latest on main
opencode plugin add github:nexusnv/opencode-php-toolkit
# Pinned (recommended for teams)
opencode plugin add github:nexusnv/opencode-php-toolkit#v0.1.1
```

Or per-project in `opencode.jsonc` (same spec forms, plus branch/commit):

```jsonc
{
  "plugins": [
    "github:nexusnv/opencode-php-toolkit#v0.1.1",
    "github:nexusnv/opencode-php-toolkit#main",
    "git+ssh://git@github.com/nexusnv/opencode-php-toolkit.git#89a8211"
  ]
}
```

> Note: some environments disable git dependency fetching (`EALLOWGIT` /
> `git dep preparation failed`). That is a local npm policy, not a repo
> problem — on such machines use the local path form below or the npm
> package instead.

Local dev:

```jsonc
{
  "plugins": ["file:///home/leonidas/dev/nexusnv/opencode-php-toolkit"]
}
```

Or CLI:

```sh
opencode plugin add file:///home/leonidas/dev/nexusnv/opencode-php-toolkit
```

## What you get

- Agents (`agents/php-*.md`, `mode: subagent`): `php-reviewer`, `php-debugger`, `php-modernizer`, `php-tester`, and `php-architect`. On install, the package's `postinstall` script copies these five files into `~/.config/opencode/agents/` as a convenience, never overwriting files that already exist (v2 `AgentEditor` has no `add`; transforms can't create agents — files are the source of truth). Set `PHP_TOOLKIT_SKIP_AGENT_COPY=1` in the environment to opt out. The script writes nothing besides those five files (the OpenCode `commands/` directory is not touched). To undo after install, delete the copied `php-*.md` files from `~/.config/opencode/agents/`.
- Skills (13: 9 advertised, 4 hidden): `php-standards`, `php-static-analysis`, `php-testing`, `php-security`, `php-modernize`, `php-composer`, `php-architecture`, `php-debug`, and the advertised `php-design-patterns` index. Hidden core pattern skills (`autoinvoke: false`) are attached only by the router: `php-pattern-strategy`, `php-pattern-adapter`, `php-pattern-decorator`, `php-pattern-state`.
- Commands (10): `/php-review`, `/php-analyze`, `/php-fix-style`, `/php-test`, `/php-audit`, `/php-upgrade`, `/php-design`, `/php-architect`, `/php-scaffold`, `/php-toolkit-status`.
- Tools (`php_*` namespace, read-only unless noted):
  - `php_project_detect` — composer intel incl. analyzer/fixer config files and `composer config.platform.php`; no exec
  - `php_lint` — `php -l` + `composer validate`
  - `php_composer_audit` — known-vulnerable dependencies (network)
  - `php_composer_outdated` — direct deps with a newer version (network; the repositories configured in the project's `composer.json` determine which hosts Composer contacts)
  - `php_static_analysis` — PHPStan (or Psalm when absent), JSON output; analysis errors count as findings; **executes project-configured code** (analyzer binaries run bootstrap files, autoload and Psalm plugins with this session's privileges)
  - `php_test` — runs `vendor/bin/pest` or `vendor/bin/phpunit` against JUnit output; **executes project code** (tests only, 300s timeout, never a bare PATH binary)
  - `php_architecture_scan` — read-only `token_get_all` structure scan; checks only explicitly configured layer boundaries and labels heuristics as hypotheses
  - `php_verify` — one normalized report for lint, composer, tests, static analysis, style and architecture; VCS-derived changed scope and test mapping; **executes project-configured tools** under session command permissions; never installs, edits or fixes
  - `php_metrics` — local usage metrics; `reset: true` clears this project's metrics, `export: true` dumps the snapshot as raw JSON (absolute project path omitted)
- Hooks: `prompt` runs deterministic routing for PHP-context prompts, `context` adds the stable L0 engineering constitution plus one compact routing-state part, `tool.execute.before` warns on destructive `composer update` / `rector process` without `--dry-run` / `php-cs-fixer fix` without `--dry-run` / `phpcbf`.

The destructive-command guard runs only for shell-like tools (`bash` and
equivalent shell/exec tools); other tools' inputs are never inspected, even when
they carry a `command` field. Within a shell command, quoted text is tokenized
rather than stripped: quoted command words (`composer 'update'`), `-c` payloads
(`sh -c 'composer update'`) and command substitutions (`$(composer update)`) are
still checked, while quoted commit messages (`git commit -m 'document rector
process usage'`) and quoted `--dry-run` options do not warn.

The warning goes to stderr: OpenCode v2's `execute.before` hook is void-only, so
it cannot block the tool, and mutating the result in `execute.after` was rejected
because it would alter structured tool output. The pattern set remains the four commands above;
`composer remove` and `composer reinstall` are reversible from
`composer.json`/`composer.lock` and would add false positives.

## Verification tool (`php_verify`)

`php_verify` runs the checks the project actually has and returns one report.
It is on demand: it never blocks a response and never runs automatically.

- Checks: `lint`, `composer`, `tests`, `static`, `style`, `architecture`.
- `scope: "changed"` (default) uses the host VCS working tree (staged, unstaged and untracked files); `scope: "all"` runs the full suite/analysis.
- `paths` overrides the changed-file set for `lint`, `static` and `style` regardless of scope. Paths must resolve inside the verification root (including through symlinks); more than 500 distinct PHP paths is rejected rather than silently truncated. Production paths are never passed to the test runner.
- Changed production files map to `{ClassName}Test.php` under the test roots; a missing mapping, an unmapped PHP change, a deleted source file, a test-runner configuration/support change or a truncated change list runs the full suite and labels the check `tests:full-suite-fallback`.
- Missing tools and configuration are reported as `unavailable`; intentionally skipped work is `skipped` with a reason code. The aggregate is `passed` only when every requested check passed, and `partial` for mixed/skipped/warning/timed-out/cancelled results.
- The tool never installs dependencies, edits configuration or applies fixes. Style checks are dry-run. Tests and static analysis execute project code, so they inherit the host's permission model; denied or approval-gated commands are reported as cancelled and never bypassed.
- `verification: "off"` removes the Build/Design/Test completion reminder; the tool remains available.

#### Composer scripts and CI conventions

Projects can map the standard verification checks to Composer scripts in the
root `php-toolkit.json`. Each script must already exist in the root
`composer.json`:

```json
{
  "verification": {
    "composerScripts": {
      "tests": "test",
      "static": "analyse",
      "style": "cs-check"
    }
  }
}
```

Mapped scripts run only when their check is explicitly included in a
`php_verify` call's `checks` array. They do not replace the detected defaults.
The toolkit invokes `composer run-script --no-interaction <name>` through the
session's command permission rules. A mapped script always runs as a
whole-project check, including when `scope` is `changed`; changed paths are not
passed to it. Composer scripts are arbitrary project code and may have side
effects, so review the script and approve or deny its command using OpenCode's
normal permission controls.

Project discovery recognizes GitHub Actions, GitLab CI, CircleCI, Bitbucket
Pipelines and Azure Pipelines manifests. It reports provider names, recognizable
PHP version values and known PHP quality tools. It does not run CI commands or
retain CI file contents. `/php-toolkit-status` shows mapped script names and
these safe CI summaries only.

### Architecture scan

`php_architecture_scan` is available by default as an on-demand tool. It scans at
most 500 PHP files with PHP 8.1+'s built-in tokenizer, has a 20-second process
limit, and does not write files or access the network. `vendor`, `node_modules`,
`.git`, `var`, and `storage` are excluded. Structure counts are metrics;
heuristics such as long methods, branching logic, static access, and large
classes are hypotheses for review, never boundary violations.

Boundary findings require valid explicit layers in the project root's
`php-toolkit.json`:

```json
{
  "architecture": {
    "layers": {
      "Domain": {
        "namespaces": ["App\\Domain\\"],
        "mayDependOn": []
      },
      "Infrastructure": {
        "namespaces": ["App\\Infrastructure\\"],
        "mayDependOn": ["Domain"]
      }
    },
    "exclude": ["src/Generated"]
  }
}
```

`mayDependOn` names other declared layers. Invalid architecture configuration
disables boundary checks and is reported as a diagnostic. `php_verify` runs the
scanner architecture check only when valid explicit layers exist; a configured
Deptrac installation continues to run as well.

The cache includes the project root, PHP file fingerprints, architecture
configuration, Composer lock fingerprint, scanner version, and toolkit version.
Files up to 1 MiB each are content-hashed while the aggregate content-hash
budget remains within 16 MiB. Once that budget is exhausted, remaining files use
path/size/mtime metadata even when each file is below 1 MiB. Larger files also
use metadata, and the report labels this best-effort mode as `metadata`.
The scanner receives the same validated boundary configuration that is bound
into the cache key, so a config change during a scan cannot poison a later
cache hit. Truncated and metadata-mode scans are not cached. Source reads are
bounded at 4 MiB per file and 64 MiB per scan; an oversized file yields an
incomplete scan, never a clean pass.

Set `architectureScan: "auto"` to enable an optional scan summary for tasks
classified as both Design and Architecture. Auto mode scans at most 100 files
with a 2-second process limit and adds only counts by result kind to model
context; full findings remain in the on-demand tool output. On a
remote-provider session, that count-only context summary is sent to the
configured provider. `architectureScan: "off"` removes the tool and automatic
summary.

## Reactive routing (0.3.0)

Routing is deterministic, silent and risk-based by default. The plugin classifies each
PHP-context prompt into at most two intents (Build, Design, Review, Debug, Test, Maintain)
and three concerns (Security, Testing, Debugging, Static analysis, Architecture, Design
patterns, Coding standards, Dependencies), then attaches up to three skills. Non-PHP
prompts attach nothing.

Pattern routing is problem-first. A generic design task attaches the `php-design-patterns`
index; one named promoted pattern (strategy, adapter, decorator, state) attaches that core
skill; two or more named patterns in an actionable task attach at most two; comparison
questions use the index. Repository and Ports & Adapters are references, not promoted
skills. The index reads at most two reference files on demand, and references never count
against the attachment budget.

`architectureMode` controls the guidance rendered in the state part: `risk` (default) asks
for a one-line rationale on small reversible changes, a stated pattern and trade-off on
moderate changes, and 2–3 options plus approval for significant boundary, persistence,
events, DI or breaking API changes; `strict` always asks for a design note and approval;
`off` removes the architecture line.

Attached is not loaded. `/php-toolkit-status` reports `selected`, `attached` and
`activated` separately; only a `session.skill.activated` event proves a skill loaded.
OpenCode still enforces skill permissions: a denied router skill is recorded but never
attached, and an `ask` skill is attached once while the host owns approval.
`/php-toolkit-status` is delivered through OpenCode's prompt hook, so on a
remote-provider session the rendered status text — including the absolute project
root — is sent to that provider.

```
PHP toolkit status
  Project: /work/app (application, high confidence, PHP ^8.3, PHPUnit + PHPStan, no framework)
  Root: /work/app (subpath: none)
  Task: generation 2
  Active: build | concerns: testing, security
  Selected: php-testing, php-security
  Attached: php-testing, php-security
  Activated: php-testing
  Pending: php-security
  Dropped: php-standards (budget:max-skills)
  Reasons: intent:build, concern:testing, concern:security, budget:max-skills
  Mode: risk | scan: off | announce: off
  Verify: last run 2026-11-08 05:31Z — failed (2 run(s), 3 finding(s))
```

`selected` is what the classifier chose, `attached` is what was merged into the
prompt, `activated` is what the host confirmed loaded, and `pending` lists attached
skills still waiting for activation. `Reasons` contains intent/concern labels and
drop reasons only — never prompt text.

```jsonc
{
  "plugins": [{
    "package": "opencode-php-toolkit",
    "options": {
      "autoSkills": "attach",
      "maxSkills": 3,
      "maxSkillChars": 12000,
      "architectureMode": "risk",
      "architectureScan": "tool",
      "announceSelections": "off",
      "verification": "remind"
    }
  }]
}
```

Escape hatches:

- `autoSkills: "hint"` records recommendations without attaching them.
- `autoSkills: "off"` restores passive behavior; the L0 constitution remains active.
- `architectureMode: "off"` disables design gating.
- `verification: "off"` removes the completion reminder for Build/Design/Test tasks.
- `maxSkillChars` is capped at 16,000.
- `architectureScan: "tool"` keeps scanning on demand (default); `"auto"`
  enables the bounded count-only Design summary; `"off"` disables scanning.
- `announceSelections` is reserved for a later phase. Routing is always silent
  by default.

### Design workflows

- `/php-design` gives a concise, risk-based design note. For small reversible work it states a short rationale and can proceed when implementation was requested; significant boundary, persistence, event, dependency-injection, security/data, or breaking API changes get options and an approval pause.
- `/php-architect` uses the `php-architect` agent for deeper repository-grounded design. It is read-only while preparing the proposal and always waits for approval before implementation.
- Both workflows stay framework-agnostic. Use the sibling Laravel or Symfony toolkit for framework-specific rules. An ADR is offered only for lasting architecture decisions and is never created without a request.

## Local metrics

`php_metrics` shows what the toolkit actually did in the project you are
working in:

```
PHP toolkit metrics (local-only, never leaves this machine)
  Project: my-app
  Tracking since: 2026-10-21 09:00Z
  PHP-mentioning prompts: 12

  Tools
    php_lint             3 runs    3 ok / 0 error   2 findings   last 2026-10-21 09:12Z
    php_project_detect   5 runs    5 ok / 0 error   0 findings   last 2026-10-21 09:14Z

  Commands
    php-review           2 invocations   last 2026-10-21 09:15Z

  Routing
    generations 3   continuations 1   resets 1
    most selected   php-testing (4), php-security (2)
    activations     3                 dropped 1

  Verification
    runs 3   passed 1   failed 1   partial 1
    checks: warning 2   skipped 2   timed out 0   cancelled 0
    findings 5   last 2026-10-21 09:20Z (failed)

  Impact: 2 issues surfaced by the toolkit in this project.
```

- **Runs / ok / error** — how often a tool ran, and whether it completed the
  work it was asked to do. A tool that could not complete it (missing `php`,
  a timeout, a file it could not read) is an *error*.
- **Findings** — issues the toolkit surfaced in your code: parse errors found
  by `php_lint`, advisories reported by `php_composer_audit`, a malformed or
  invalid `composer.json`. A lint that finds a broken file is a *successful*
  lint with a finding, not an error.
- **Per project.** Each project root gets its own document, so the snapshot
  describes the codebase you are in. A tool pointed at a directory outside the
  active project is counted against that directory instead, so one project's
  numbers never absorb another's. Pass `allProjects: true` to `php_metrics`
  for the machine-wide breakdown. That view is eventually consistent: a
  session running elsewhere may still have unsaved events.
  `php_metrics` also accepts `reset: true` to clear this project's metrics
  (immediate, no undo — the document is replaced with an empty one, which
  also prevents machine-global legacy history from being re-adopted here) and
  `export: true` to return the snapshot as raw JSON instead of the rendered
  view (export reflects the state before any `reset` is applied; the
  absolute `projectPath` is omitted so the export keeps the rendered view's
  no-absolute-paths promise; combined with `reset`, the JSON is followed by
  the reset confirmation).

### Privacy

Metrics themselves never leave your machine:

- Metrics are written to OpenCode's local storage only
  (`~/.local/share/opencode/opencode.db`, key `php-toolkit.metrics.<hash>`).
- Session routing state is written to the same local storage under
  `php-toolkit:session:<sessionID>`: project profile summary, task generation,
  intent/concern labels and skill IDs. It never stores prompt text, file contents or
  code. The stored document retains the local project root for scope validation; the
  model-facing state part contains no absolute path.
- The plugin makes no outbound requests of its own.
- Only counts, timestamps, routing labels and the project path are recorded — never file
  contents, file names, code or prompt text.

Two things worth knowing precisely:

- **`php_composer_audit` and `php_composer_outdated` reach the network.**
  They run
  `composer audit` / `composer outdated`, which contact the repositories
  configured in the project's `composer.json` (Packagist by default) to look
  up known vulnerabilities and newer releases. That request is made by
  Composer, on your behalf, when you ask for it — the plugin does not
  transmit anything itself, and a project pointing Composer at other hosts
  determines where the requests go.
- **`php_test` executes project code.** It runs the project's own test suite
  (vendor binary only, explicit working directory, 300s timeout) — treat it
  like running `vendor/bin/phpunit` yourself.
- **The snapshot is tool output.** `php_metrics` returns the snapshot as tool
  content, so with a remote model provider it is included in that request.
  The snapshot therefore contains no absolute paths, no file names and no
  code — only counts, timings and the project folder name.

Removing the plugin does not delete the metrics: the rows stay in OpenCode's
local database. To drop a project's history, delete its
`php-toolkit.metrics.<hash>` row (or the whole database).

## Verify

```sh
npm install
npm run typecheck
npm test
npm run build
node -e "import('./dist/index.js').then(m=>console.log(m.default.id))"
php -l fixtures/php-sample/src/Calculator.php
```

> The test suite needs Node >= 22.12 (vitest 5). The published plugin itself
> runs on Node >= 20. The tests use fake `php` and `composer` executables, so
> they do not need PHP or Composer installed.

CI runs the same checks on every push to `main` and on pull requests
(Node 22/24 with a `dist/`-drift check — any change to `src/` must ship with
the rebuilt `dist/` in the same commit — plus a Node 20 compat job that skips
the suite). See [CHANGELOG.md](./CHANGELOG.md) for what changed between
releases.

## Layout

```
index.js — package entrypoint shim (required: OpenCode loads a plugin
  directory via <dir>/index.ts|index.js, not package.json main).
  Re-exports ./dist/index.js. Keep it in `files` for publishing.
src/index.ts — Plugin.define entry
src/content.ts — markdown loader + skill/command manifests
src/tools/detect.ts — composer.json intel, no exec
src/tools/php-tools.ts — php -l, composer validate/audit/outdated, static analysis (phpstan/psalm), test runner (phpunit/pest); timeouts + AbortSignal throughout; each returns its own outcome + findings
src/constitution.ts — stable L0 engineering constitution
src/config.ts — plugin options with safe defaults
src/profile.ts — per-session project profile (application/library confidence, tools, layout)
src/routing/ — deterministic classifier, selector, task boundary, session state, persistence, permissions and orchestrator
src/context/parts.ts — L0 and compact routing-state system parts
src/status/toolkit-status.ts — `/php-toolkit-status` snapshot
src/hooks/php-context.ts — PHP triggers and destructive-pattern guard
src/metrics/store.ts — per-project metrics v3 document (storage, migration, merged writes)
src/metrics/registry.ts — one document per project, work attributed to the right one
src/metrics/format.ts — snapshot rendering
src/verify/ — php_verify orchestration: check adapters, changed scope, test mapping, permissions, report and metrics types
agents/php-*.md, commands/php-*.md, skills/php-*/SKILL.md
fixtures/php-sample/ — minimal PSR-4 app for smoke tests
test/ — vitest suite (metrics store, registry, snapshot format, tool outcomes)
```

> Sibling plugins (`opencode-laravel-toolkit`, `opencode-symfony-toolkit`)
> must follow the same layout: root `index.js` shim + `dist/` build +
> `php-*`-style ID prefix (`laravel-*`, `symfony-*`) to avoid collisions.

## License

MIT — NexusNV.

## Releasing

1. `npm run build` (commits fresh `dist/` — required for git installs).
2. Bump `version` in `package.json` and update the README install pins (npm
   version, git tag and commit example) to the new release.
3. Commit, tag `vX.Y.Z`, push all three.
4. Publish, preferring **npm Trusted Publishing (OIDC)** from the
   `.github/workflows/release.yml` workflow (filename on npmjs.com:
   **`release.yml`**; it runs `npm publish`, no token; provenance automatic).
   `git push` the tag to trigger it, or dispatch `workflow_dispatch` on
   `main` with `ref: vX.Y.Z`. One-time npmjs.com setup on
   `opencode-php-toolkit` → Settings → Trusted publishing → GitHub Actions:
   org/user `nexusnv`, repo `opencode-php-toolkit`, workflow `release.yml`,
   allow `npm publish`. Local fallback: `npm publish --no-provenance`
   (local publishes can't attest).
5. Fresh versions take a few minutes to appear (staged `0.0.0-stage`
   placeholder first). Machines with `min-release-age` in `~/.npmrc` won't
   `plugin add` them until that age passes — allow `0` temporarily to
   verify, then restore.
