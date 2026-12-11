# NES Consumer Commands and Agent Skill Integration

- **Work item:** 003 — Consumer commands
- **Status:** Accepted design; implementation pending
- **Depends on:** Assessment Protocol 1.0.0 (`specifications/`)
- **Language:** English

This is a disposable development work item. Version it with its implementation
and delete it when the work is complete. Durable outcomes belong in
`specifications/`, `README.md`, `CONTRIBUTING.md`, `ROADMAP.md`, `AGENTS.md`
or code.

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

### 2.5 Resolved open questions

The repository owner answered the work item's open questions after the initial
design review.

| ID | Question | Decision |
| --- | --- | --- |
| D21 | Change-plan form | **Change Plan v1** is a versioned contract: a fourth specification in `specifications/` with a Draft 2020-12 schema in `schemas/v1/`. `install` and `fix` emit it with `--dry-run --format json`, so agents and humans can review it before `--yes`. `nes-core` validates it structurally and semantically. |
| D22 | Dependency installation | `install` only edits the dependency manifest, using the versions the standard defines, and prints the package-manager command the user should run (for example `pnpm install`). NES never runs the package manager or any other project code, so the project's lifecycle scripts never execute. |
| D23 | Projects without Git | Without a Git working tree, `install` and `fix` refuse to write (exit `1`) and explain why; `--force` accepts the risk. `--dry-run` always works. NES creates no backups, which would be traces. |
| D24 | Declined confirmation | Declining the confirmation exits `4` ("cancelled by the user; nothing changed"), distinct from success (`0`) and operational failure (`1`). Interruption with Ctrl+C follows the `130` convention. |
| D25 | Registry transport | The CLI downloads the `@nardini/nes-registry` tarball directly from the npm registry over HTTPS, without executing npm. It verifies the npm `sha512` integrity and the Registry manifest's SHA-256 values before caching, and it honors the registry URL and proxy the user configured for npm, so company mirrors work. |
| D26 | Supported agent hosts | `skills install` supports Claude Code and OpenAI Codex first. Their user and project skill directories are confirmed against each host's official documentation during implementation. |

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
| `--yes`, `--dry-run`, `--force` | install, fix, apply | See D7–D9. |
| `--scope <user\|project>` | skills install | See D20. |
| `--host <claude-code\|codex>` | skills install | Target agent host (D26). Asked interactively when omitted; required without a terminal when more than one host is detected. |

### 3.2 Exit codes

The Diagnostic Report specification defines the codes: `0` success, `1`
operational failure, `2` non-compliance (enforcement), `3` undetermined
compliance (enforcement), `64` usage error. For `install` and `fix`:

- `0`: the plan was applied, or nothing needed to change.
- `1`: operational failure, including a refused dirty working tree or a project
  without Git when `--force` is absent (D23).
- `4`: the user declined the confirmation; nothing changed (D24).
- `64`: invalid invocation, including `--yes` combined with `--dry-run`.
- `130`: interrupted with Ctrl+C before writing.

Change Plan v1 (D21) restates these codes normatively.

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

The plan follows **Change Plan v1** (D21). Each change records at least the
target path, the operation, the requirement and `fixId` (for `fix`) that justify
it, and the resulting content or patch, so a reviewer can trace every write to a
requirement. The specification work defines the exact fields.

Dependencies follow D22: `install` edits the manifest with the versions the
standard defines, then prints the package-manager command; the lockfile changes
only when the user runs that command.

### 3.6 `nes apply <plan.json>`

Applies a saved Change Plan v1 exactly as reviewed, whether `install` or `fix`
produced it. It validates the plan and its preconditions first, then follows
D7–D9, D23 and D24 and the exit codes of §3.2. This lets a person or an agent
review a `--dry-run --format json` plan and approve precisely what is written.

### 3.7 `nes requirements`

- `nes requirements list <domain> [--category <id>]` lists requirement IDs,
  titles, levels and categories.
- `nes requirements show <id>... [--format json]` returns the full canonical
  requirements, including strategy `guidance` (D16).

### 3.8 `nes report`

- `nes report validate <derived.json> --original <report.json>` runs
  `validateReport` with the original and the canonical requirements (D17). Exit
  `0` if valid, `1` if invalid, `64` on usage errors.
- `nes report render <report.json> [--format text|markdown]` renders any valid
  report, original or derived (D18).

### 3.9 `nes skills install <domain>`

Installs the domain's agent skill from the Registry `skills/` pillar into the
chosen scope (D20) for Claude Code or OpenAI Codex (D26). Skills are copied
byte-for-byte; NES adds nothing to them.

## 4. Registry resolution, cache and configuration

- The engine resolves Registry versions independently of its own version and
  never embeds one.
- Cache location (D4): `$XDG_CACHE_HOME/nes` or `~/.cache/nes` on Linux,
  `~/Library/Caches/nes` on macOS, `%LOCALAPPDATA%\nes\Cache` on Windows.
- User configuration (D2): `$XDG_CONFIG_HOME/nes` or `~/.config/nes` on Linux,
  `~/Library/Application Support/nes` on macOS, `%APPDATA%\nes` on Windows.
- Transport (D25): the CLI fetches package metadata and the tarball of
  `@nardini/nes-registry` from the npm registry over HTTPS and extracts it in
  process, without executing npm or package scripts. It honors the npm registry
  URL and proxy settings the user configured.
- The tarball's npm `sha512` integrity is verified before extraction, and every
  artifact is verified against the Registry manifest's SHA-256 values before use.
  A mismatch discards the cache entry and reports it.
- Extraction enforces containment: no absolute paths, traversal, links or
  device files.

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
| `install` with new dependencies | The manifest changes and the package-manager command is printed; no process is spawned. |
| Project without Git | `install` and `fix` refuse with exit 1 unless `--force` is given; `--dry-run` works. |
| Declined confirmation | Exit 4; the project tree is unchanged. |
| `--dry-run --format json` | Emits a Change Plan v1 document that passes core validation. |
| Registry tarball | Integrity mismatches, traversal entries and links are rejected; nothing outside the cache is written; npm is never executed. |
| Skill hosts | Claude Code and OpenAI Codex fixtures receive byte-identical skills in the chosen scope. |

## 7. Open questions

- **Q7. Private registry authentication.** Honoring company mirrors (D25) may
  require credentials from the user's npm configuration. Decide whether and how
  the CLI reads them without exposing or copying secrets.

## 8. Out of scope

- The TypeScript/TSDoc standard and its checks (next work item).
- Waivers, scoring, SARIF, historical comparison, and remote plugins.
- Publishing packages.

## 9. Execution order

1. Specify Change Plan v1 (specification, schema, generated types, validators
   and fixtures), following the Assessment Protocol's conventions.
2. Implement Registry resolution and `requirements`, `report validate`,
   `report render`.
3. Implement `doctor` and `validate` with the TypeScript/TSDoc standard as the
   first domain.
4. Implement `install`, `fix`, `apply` and `skills install`.
