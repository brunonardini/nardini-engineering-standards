# @nardini/nes-cli

The `nes` command of [Nardini Engineering Standards](https://github.com/brunonardini/nardini-engineering-standards)
(NES). It assesses a project against a versioned engineering standard and reports
which requirements pass, fail or still need review. It works without API keys or
LLMs.

## Installation

```bash
npm install --global @nardini/nes-cli @nardini/nes-registry
```

Node.js 24 or later is required. `@nardini/nes-registry` holds the standards. The
CLI does not download Registry content yet, so every command that reads standards
takes the installed Registry with `--registry`:

```bash
NES_REGISTRY="$(npm root --global)/@nardini/nes-registry/dist"
nes doctor typescript --registry "$NES_REGISTRY"
```

## Commands

Commands accept a canonical domain ID or its alias, for example `typescript` or
`ts`.

| Command | Behavior |
| --- | --- |
| `nes doctor <domain>` | Diagnose the current directory. Exits 0 when the diagnosis completes, even with violations. |
| `nes doctor <domain> --check` | Same diagnosis, enforcing mandatory (MUST) requirements. Exits 2 when non-compliant and 3 when compliance is undetermined. |
| `nes plan <domain>` | Interactively choose TypeScript adoption changes and write `nes-<canonical-domain>-plan.json`. No changes are applied. |
| `nes requirements list <domain>` | List the requirements of a domain. |
| `nes requirements show <ids...>` | Show requirements with their strategies and semantic guidance. |
| `nes report validate <report>` | Validate a Diagnostic Report; with `--original`, validate a derived report against the report it extends. |
| `nes version`, `nes --version` | Report the engine version. |

Options:

- `--registry <path>`: Registry directory containing `manifest.json` and
  `artifacts/`. Required by every command that reads standards.
- `--category <category>`: restrict `doctor`, `plan` and
  `requirements list` to a requirement category. Repeatable.
- `--format text|json`: `json` prints the canonical Diagnostic Report (or the
  requirement definitions).
- `--output <path>`: write the report to this file instead of stdout.

Running `nes` without arguments prints help.

Use `nes doctor <domain> --check` to enforce mandatory requirements in CI and
scripts. Use `nes report validate` to validate Diagnostic Reports.

## TypeScript adoption planning

```bash
nes plan ts --registry "$NES_REGISTRY"
nes plan ts --list --registry "$NES_REGISTRY"
nes plan ts --include TS-CMP-001 --include libraries --registry "$NES_REGISTRY"
nes plan ts --include skill:codex --scope user --output /tmp/ts-plan.json --registry "$NES_REGISTRY"
```

Choices include requirement IDs for compiler flags, module settings and lint
setup, `libraries` for missing development dependencies, and `skill:codex`,
`skill:claude-code`, `rule:codex`, `rule:claude-code` for agent artifacts.
Use `--list` for the choices available in the selected categories.
`--include` is repeatable; `--include none` selects an empty plan. `--all`
explicitly selects all available choices and cannot be combined with `--include`.
Without a terminal, `--include` or `--all` is required; no prompt starts.

Artifact scope is selected interactively, recommending `user`; unattended runs
default to `user`. `--scope user|project` sets it explicitly. Skills target
`.agents/skills/<id>/` for Codex and `.claude/skills/<id>/` for Claude Code,
relative to the project or home directory. Claude rules target
`.claude/rules/typescript.md`. Codex rules target project `AGENTS.md` only;
user-scope Codex rules are reported as unsupported. Existing different artifacts
are preserved and reported as conflicts.

The plan embeds the original diagnosis, selections, project changes and separate
artifact targets. The filename uses the canonical domain, even with `ts`.
`--output` overrides it. Existing files and symbolic links are never overwritten.
An occupied output path is reported before project analysis or interactive
questions. Use `--output` to choose another destination. `--list` does not write
a plan and does not require an available output path.
The only write is the plan document; no configuration, library or skill is installed.

Supported edits preserve JSONC comments and unrelated properties. Existing
dependency versions are preserved; missing versions come from Registry tooling
metadata. Existing ESLint configurations, compound lint scripts, unresolved
inheritance and ambiguous runtime changes require manual review. TSDoc source
corrections remain review items. A selected change does not guarantee that the
project will compile, lint or become compliant. Omitting a MUST does not waive it.

After generation, the terminal highlights the saved plan path and summarizes
selected choices, files to create/modify/delete, and project or user destinations.
Sections appear as Planned changes, Project, Summary, Plan saved, and Review notes
when review is needed. File actions use WILL CREATE, WILL MODIFY and WILL DELETE
to indicate proposed changes.
Review notes are grouped to avoid repeated warnings. The summary does not print
file contents or diffs; the JSON plan retains every change and instruction.
Colors are enabled only on supported terminals and are disabled when `NO_COLOR`
is present. Redirected output remains plain, even with `FORCE_COLOR`.

`apply` is not available yet. Review the saved JSON plan; no command executes its
instructions.

## Guarantees

- **Read-only diagnosis.** `doctor` (including `--check`) never writes to the
  assessed project except for an explicitly requested report `--output`.
- **No project code.** Checks read files as data. NES never runs the project's
  package manager, scripts or other code.
- **No traces.** No configuration, lock or cache file is created in the project.
  `plan` writes only its requested plan document. There is no telemetry.
- **Honest results.** A check that cannot read what it needs reports an
  unresolved result, never a pass. Semantic requirements stay unresolved until an
  agent or a person reviews them.

## Exit codes

| Code | Meaning |
| --- | --- |
| 0 | Success; for `doctor --check`, mandatory requirements are compliant or not applicable. |
| 1 | Operational failure, such as an unreadable Registry or an invalid report. |
| 2 | `doctor --check`: mandatory requirements are not compliant. |
| 3 | `doctor --check`: compliance could not be determined. |
| 64 | Usage error (`EX_USAGE`): unknown command, domain, category or option. |
| 130 | Interactive planning interrupted; no plan is written. |

Help and version output go to stdout. Usage errors print a diagnostic and help on
stderr.

## Output

Text output is styled only when the stream is a terminal with color support.
Redirected output stays plain, even with `FORCE_COLOR`; `NO_COLOR` disables
styling. In text output, failed SHOULD requirements are labeled `WARN` because
they do not block mandatory compliance.

## Planned

Registry downloads and caching, `apply <plan>`, artifact installation through
`install <type> <artifact-id>`, and report rendering are planned. See the
[roadmap](https://github.com/brunonardini/nardini-engineering-standards/blob/main/ROADMAP.md).

## License

[MIT](https://github.com/brunonardini/nardini-engineering-standards/blob/main/LICENSE)
