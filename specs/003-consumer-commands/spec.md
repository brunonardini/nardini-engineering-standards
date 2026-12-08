# NES Consumer Commands and Agent Skill Integration

- **Work item:** 003 — Consumer commands
- **Status:** Accepted design; implementation pending
- **Depends on:** Assessment Protocol 1.0.0 (`specifications/`)
- **Language:** English

This is a disposable development work item. Version it with its implementation
and delete it when the work is complete. Durable outcomes belong in
`specifications/`, `README.md`, `AGENTS.md` or code.

## 1. Context

NES must work as an auditor and configurator on any project: the maintainer's
own repositories, company projects, and third-party projects of community users.
Two capabilities share one set of contracts:

- **The CLI** performs every check that can be decided deterministically. It
  needs no API key, no LLM and no token cost.
- **Agent skills** consume the CLI's results and investigate only what cannot be
  decided deterministically. They never reimplement CLI checks.

The Assessment Protocol already enforces this split: derived reports may add
only semantic assessments (`DERIVED_STRATEGY`), and provenance is verified
against the original report.

## 2. Decisions

Each decision below was confirmed by the repository owner on 2026-12-08.

### 2.1 No traces in assessed projects

| ID | Decision |
| --- | --- |
| D1 | **Stateless by default.** The selected standard is the desired state. Every `doctor` and `validate` run recomputes the difference between the standard and the project. NES creates no lock or configuration file in the project. |
| D2 | **Opt-in configuration only.** Pinning Registry versions or selections requires a configuration that the user passes explicitly with `--config <path>` or stores in the user configuration directory. NES never creates it automatically. Project-level `nes.json` and `nes.lock.json` are not planned. |
| D3 | **Read-only audits.** `doctor` and `validate` never write to the project. A report is written only to an explicit `--output` path. |
| D4 | **Cache outside the project.** Registry content and caches live in the operating system cache directory, never in the assessed repository. |
| D5 | **No NES marks.** `install` and `fix` add no banners, generated-by comments, `nes` fields, `@nardini/*` dependencies or hooks. They follow the project's existing conventions (indentation, line endings, final newline, key order) and produce minimal, idempotent diffs. The result is indistinguishable from the same change made by a person or another tool. |
| D6 | **Zero telemetry.** Network access is used only to resolve Registry content. Offline mode works with cached or local Registry content. |

### 2.2 Safe modification

| ID | Decision |
| --- | --- |
| D7 | `install` and `fix` compute a change plan first, show the diff, and ask for confirmation in an interactive terminal. |
| D8 | `--yes` applies without prompting (CI and agents). `--dry-run` shows the diff and writes nothing. |
| D9 | A dirty working tree is refused unless `--force` is given. |

### 2.3 Command taxonomy

| ID | Decision |
| --- | --- |
| D10 | `nes doctor <domain>` is an informational, read-only diagnosis. |
| D11 | `nes validate <domain>` uses the same aggregation in enforcement mode for mandatory (MUST) requirements. |
| D12 | `nes install <domain>` applies the configuration and tooling a standard requires. |
| D13 | `nes fix <domain>` applies automatic remediations identified by `fixId`. |
| D14 | Commands accept the canonical domain ID or a catalog alias (`typescript`, `ts`) and `--category <category>`, which filters by the requirement `category`. |

### 2.4 CLI and agent skill integration

| ID | Decision |
| --- | --- |
| D15 | The CLI emits a canonical JSON Diagnostic Report (`--format json`, to stdout or `--output`) as the skill's input. |
| D16 | The CLI exposes requirement content and semantic `guidance`, because reports omit descriptions by design. |
| D17 | The CLI validates a skill-produced derived report against its original. |
| D18 | The CLI renders a derived report as text or Markdown with the same presentation as `doctor`. |
| D19 | Skills are named after the canonical domain ID (`nes-doctor-typescript`). Aliases exist only in the CLI; the skill description mentions them for activation. |
| D20 | Installing skills asks the user for the scope and recommends the user scope (the agent host's user skills directory). Project scope is available on request. Without an interactive terminal, the user scope is assumed and reported in the output. |

## 3. Command contracts

All commands are implemented in `nes-core` and presented by `nes-cli`. Names
in this section are proposals unless they appear in a decision above.

### 3.1 Common options

| Option | Commands | Behavior |
| --- | --- | --- |
| `--category <id>` | doctor, validate, install, fix, requirements | Restrict selection to requirements of one category. Repeatable. Unknown categories are usage errors. |
| `--format <text\|json\|markdown>` | doctor, validate, requirements, report render | Output format. `text` is the default for terminals. `json` is the canonical machine output. |
| `--output <path>` | doctor, validate | Write the report to a path the user chose. This is the only way an audit writes a file. |
| `--config <path>` | all | Load an explicit configuration (D2). |
| `--registry <version\|path>` | all | Select a Registry version or a local Registry directory. |
| `--offline` | all | Never access the network; fail with exit 1 if the required content is not cached or local. |
| `--yes`, `--dry-run`, `--force` | install, fix | See D7–D9. |
| `--scope <user\|project>` | skills install | See D20. |

### 3.2 Exit codes

The Diagnostic Report specification defines the codes: `0` success, `1`
operational failure, `2` non-compliance (enforcement), `3` undetermined
compliance (enforcement), `64` usage error. For `install` and `fix`:

- `0`: the plan was applied, or nothing needed to change.
- `1`: operational failure, including a refused dirty working tree.
- `64`: invalid invocation, including `--yes` combined with `--dry-run`.

### 3.3 `nes doctor <domain>`

1. Resolve the Registry (§4) and the domain catalog, then select requirements
   (default selection, `--category`).
2. Discover the project and build the assessment plan.
3. Run registered deterministic and heuristic checks. Record semantic strategies
   as `NOT_EVALUATED` with evaluator `engine` and a `SEMANTIC_REVIEW_REQUIRED`
   limitation.
4. Aggregate with the shared pure helper and render the result.

Exit `0` when the diagnosis completes, even with violations; `1` otherwise.

### 3.4 `nes validate <domain>`

The same pipeline as `doctor`, reported in enforcement mode: `2` for
non-compliance, `3` for undetermined compliance, `0` for compliant or not
applicable. `--report <derived.json>` evaluates a derived report (for example,
one enriched by a skill) instead of running checks. The derived report must pass
D17 validation first.

### 3.5 `nes install <domain>` and `nes fix <domain>`

Both commands build a **change plan**, then follow D7–D9.

- `install` reaches the configuration a standard requires: tool configuration
  files, development dependencies, and scripts.
- `fix` applies automatic remediations referenced by `fixId` in findings from a
  fresh `doctor` run.
- Plans are idempotent: running the command twice yields an empty second plan.
- Writes preserve the project's conventions (D5). Unchanged files are never
  rewritten.

The change plan needs its own contract before implementation (§7, Q1).

### 3.6 `nes requirements`

- `nes requirements list <domain> [--category <id>]` lists requirement IDs,
  titles, levels and categories.
- `nes requirements show <id>... [--format json]` returns the full canonical
  requirements, including strategy `guidance` (D16).

### 3.7 `nes report`

- `nes report validate <derived.json> --original <report.json>` runs
  `validateReport` with the original and the canonical requirements (D17). Exit
  `0` if valid, `1` if invalid, `64` on usage errors.
- `nes report render <report.json> [--format text|markdown]` renders any valid
  report, original or derived (D18).

### 3.8 `nes skills install <domain>`

Installs the domain's agent skill from the Registry `skills/` pillar into the
chosen scope (D20). Skills are copied byte-for-byte; NES adds nothing to them.

## 4. Registry resolution, cache and configuration

- The engine resolves Registry versions independently of its own version and
  never embeds one.
- Cache location (D4): `$XDG_CACHE_HOME/nes` or `~/.cache/nes` on Linux,
  `~/Library/Caches/nes` on macOS, `%LOCALAPPDATA%\nes\Cache` on Windows.
- User configuration (D2): `$XDG_CONFIG_HOME/nes` or `~/.config/nes` on Linux,
  `~/Library/Application Support/nes` on macOS, `%APPDATA%\nes` on Windows.
- Cached content is verified against the Registry manifest's SHA-256 values
  before use. A mismatch discards the entry and reports it.

## 5. Agent skill workflow

1. Run `nes doctor <domain> --format json --output <temporary path>`. The
   temporary path is outside the project.
2. Read the report. Select only semantic plan entries left `NOT_EVALUATED` and
   heuristic candidates.
3. For each, load guidance with `nes requirements show <id> --format json`.
4. Investigate the code and record semantic assessments, with evidence that
   links each conclusion to observed code, tests or contracts.
5. Write a derived report (`derivedFrom`) and validate it with
   `nes report validate`. Fix and retry while it is invalid.
6. Render it with `nes report render` and present the result.

Skills must not re-run, override or contradict deterministic results. When the
CLI is unavailable, the skill stops and explains how to install it; it never
falls back to performing deterministic checks itself.

## 6. Verification requirements

| Scenario | Expected |
| --- | --- |
| `doctor` and `validate` on a fixture project | The project tree is byte-identical before and after, with no new files. |
| `--output` | Only the named file is written. |
| Registry resolution | Files are written only under the cache directory. |
| `install` / `fix` output | The diff contains no NES marks (banner, comment, field, `@nardini/*` dependency, hook). |
| Convention preservation | Fixtures with tabs, two- and four-space indentation, CRLF, and no final newline keep their style. |
| Idempotency | A second `install` or `fix` produces an empty plan. |
| Dirty working tree | Refused with exit 1 unless `--force` is given. |
| Non-interactive `install` without `--yes` | Fails without writing; never waits for input. |
| Network | No request other than Registry resolution; `--offline` makes none. |
| Derived report from a skill fixture | Accepted by `nes report validate`; a derived report that adds deterministic results is rejected. |
| Skill installation without a TTY | Installs to user scope and reports the path. |

## 7. Open questions

- **Q1. Change-plan contract.** Should the plan be a versioned schema
  (alongside the protocol) so agents can review it before `--yes`?
- **Q2. Dependency installation.** Should `install` only edit manifests and print
  the package-manager command, or run the project's package manager? Running it
  executes the project's lifecycle scripts, which needs explicit authorization.
- **Q3. Projects without Git.** How should `install` and `fix` protect
  uncommitted work when there is no working tree to inspect?
- **Q4. Declined confirmation.** Should declining the prompt exit `0` (nothing
  changed) or a distinct code?
- **Q5. Registry transport.** Resolve the `@nardini/nes-registry` npm tarball
  directly from the npm registry, or use another distribution channel?
- **Q6. Supported agent hosts.** Which hosts and user-scope directories does
  `skills install` support first?

## 8. Out of scope

- The TypeScript/TSDoc standard and its checks (next work item).
- Waivers, scoring, SARIF, historical comparison, and remote plugins.
- Publishing packages.

## 9. Execution order

1. Resolve the open questions and specify the change-plan contract.
2. Implement Registry resolution and `requirements`, `report validate`,
   `report render`.
3. Implement `doctor` and `validate` with the TypeScript/TSDoc standard as the
   first domain.
4. Implement `install`, `fix` and `skills install`.
