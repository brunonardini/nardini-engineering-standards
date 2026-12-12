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
| `nes plan <domain>` | Choose actionable TypeScript changes and a temporary directory (suggested `.nes/`), then save the plan there. Proposals are never applied. |
| `nes apply <plan>` | Validate and preview a TypeScript Adoption Plan, then apply after confirmation. |
| `nes install <type> <artifact-id>` | Plan and apply one TypeScript skill, rule or development library. |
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
nes plan ts --include TS-CMP-001 --directory .nes --add-to-gitignore --registry "$NES_REGISTRY"
nes plan ts --include skill:codex --scope user --output /tmp/ts-plan.json --registry "$NES_REGISTRY"
```

Choices include requirement IDs for compiler flags, module settings and lint
setup, `libraries` for missing development dependencies, and `skill:codex`,
`skill:claude-code`, `rule:codex`, `rule:claude-code` for agent artifacts.
Use `--list` for the choices available in the selected categories.
Only choices that generate validated file changes are listed. Already satisfied
requirements, present dependencies, identical installed artifacts, conflicts and
unsupported edits are omitted. `--include` rejects choices unavailable for the
current project and target scope. `--list` keeps its JSON array output and returns
`[]` when no actions remain.
`--include` is repeatable; `--include none` selects an empty plan. `--all`
explicitly selects all available choices and cannot be combined with `--include`.
Without a terminal, `--include` or `--all` is required; no prompt starts.
When no actions are available, neither selections nor a terminal are required:
the command reports the assessed state, exits 0 and writes no plan, even with
`--output`. Verified automatic compliance is reported separately from unresolved
requirements; manual-only work is never described as compliance. Optional artifact
installations can still be available in an otherwise conforming project.

Artifact scope is selected interactively, recommending `user`; unattended runs
default to `user`. `--scope user|project` sets it explicitly. Interactive scope
selection precedes action selection so that
every offered artifact has changes at its actual destination. Skills target
`.agents/skills/<id>/` for Codex and `.claude/skills/<id>/` for Claude Code,
relative to the project or home directory. Claude rules target
`.claude/rules/typescript.md`. Codex rules target project `AGENTS.md` only;
user-scope Codex rules are unavailable. Existing different artifacts
are preserved and omitted from available choices.

The plan embeds the original diagnosis, selections, project changes and separate
artifact targets. The filename uses the canonical domain, even with `ts`.
Before saving, interactive runs ask for a temporary directory and suggest `.nes/`
(including the leading dot). Without a terminal, `.nes/` is used by default.
`--directory <path>` supplies the directory explicitly, including a directory
outside the project. The default filename is `nes-<canonical-domain>-plan.json`
inside that directory. `--output <path>` instead selects the exact file and skips
the directory question; it cannot be combined with `--directory`.
Missing parent directories are created with owner-only permissions where supported;
the plan remains owner-readable and writable. Existing files and symbolic links
are never overwritten, and directory ancestors must not traverse links.
An occupied output path is reported after action discovery and before interactive
action selection. Use `--output` to choose another destination. `--list` does not write
a plan and does not require an available output path.
When actions exist but none are selected, the default plan document is omitted;
explicit `--output` can still request an empty selection document. No available
actions always means no document, including when an existing plan occupies the
default path.
When the project `.nes/` directory is used, `plan` checks the project's
`.gitignore` rules, including patterns and negations. If `.nes/` is not ignored,
interactive runs offer to append `/.nes/`, defaulting to decline. Use
`--add-to-gitignore` to explicitly approve this edit without a question. Without
a terminal and without that flag, `.gitignore` is preserved and a warning is
shown. Existing effective rules are not duplicated. Comments, existing bytes and
newline style are preserved; unsafe ignore files are rejected. This option only
applies to the project-root `.nes/`, including its subdirectories, and cannot be
combined with `--list`. No actions or no default document means no ignore edit.

The plan document, required directories and the separately approved ignore rule
are the only writes; no proposed configuration, library or skill is installed.
If saving fails, the prior ignore file is restored and new documents and empty
directories are removed. No files are staged or committed. Editing `.gitignore`
itself dirties the working tree: commit that edit before applying without
`--force`. Once the rule is committed, a new ignored plan does not dirty the tree.
Other staged or unstaged changes still block clean-tree application. `.nes/` is
scratch storage retained for review; plans are not automatically deleted.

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

When a generated plan contains file changes, **Next step: review and apply the
plan** presents `nes apply` with the saved filename on its own line. The command
is bold and cyan on supported terminals, with no prompt prefix, so the complete
line can be copied directly. The following sentence explains that execution
lists files and asks for confirmation, with the full diff available through
`--diff`. When the plan
has no project or agent artifact file changes, the output ends with **No changes
to apply.** and omits the apply command. Review notes remain visible.

## Applying and installing TypeScript changes

```bash
nes apply .nes/nes-typescript-plan.json --dry-run --registry "$NES_REGISTRY"
nes apply .nes/nes-typescript-plan.json --dry-run --diff --registry "$NES_REGISTRY"
nes apply .nes/nes-typescript-plan.json --yes --registry "$NES_REGISTRY"
nes install skill nes-doctor-typescript --host codex --scope user --registry "$NES_REGISTRY"
nes install rule typescript --host claude-code --scope project --registry "$NES_REGISTRY"
nes install library typescript --registry "$NES_REGISTRY"
```

`apply` accepts the Adoption Plan written by `plan`. It validates every section,
canonical requirement reference, destination and current file hash before writing.
The default preview lists every file, grouped under its resolved project or home
root, with operation markers: green `+ CREATE`, cyan `~ MODIFY`, red `- DELETE`.
Labels remain readable without color. Shared destinations appear once, followed
by totals and unique relevant review notes. File contents are omitted by default.
Use `--diff` with either `apply` or `install` to include complete unified diffs;
combine it with `--dry-run` for a detailed read-only preview.
Review the plan before approving; validation does not
authenticate its producer or guarantee compliance.

Both commands ask for confirmation, defaulting to decline. Use `--yes` to approve
without interaction or `--dry-run` to validate and preview without writing.
Without a terminal, one of these flags is required. Declining exits 4.
After successful application, the output reports actual operation counts, such
as `Applied: 3 files created.`, then any unique manual instructions under
**Next steps (manual)**. Instructions are never executed; commands appear on
their own lines in cyan. Dry runs, declined confirmations and failed applications
do not print post-application instructions.
They require a clean Git project, including untracked files, unless `--force`
explicitly accepts dirty or non-Git state. A generated plan inside the project is
untracked unless its directory is ignored; generate outside the project if preferred.
`apply` never edits `.gitignore` or stages files to satisfy its Git preconditions.
Force never bypasses validation, containment or stale file hashes. Reapplying a
nonempty plan fails its original preconditions; regenerate the plan for the new
state. A fresh installation of identical artifacts produces no file changes.

`install` generates its plan in memory and saves no plan document. Supported IDs:

| Type | Artifact IDs |
| --- | --- |
| `skill` | `nes-doctor-typescript` |
| `rule` | `typescript` |
| `library` | `typescript`, `eslint`, `typescript-eslint`, `eslint-plugin-tsdoc` |

Agent artifacts accept `--host codex|claude-code` (default `codex`) and
`--scope user|project` (default `user`). Codex rules require `--scope project`.
Library installation adds only the selected missing development dependency to
`package.json`, using Registry tooling metadata and preserving existing versions.
Existing conflicting agent artifacts remain unchanged and are reported for review.

Application creates missing parent directories, preserves modified file modes,
and restores previous contents and removes newly created files and directories
if writing fails. Any restoration failure identifies its paths. Avoid concurrent
edits during application. Paths through symbolic links and Git metadata are
rejected. Instructions are displayed without execution: run your package manager
yourself to install dependencies and update lockfiles.

## Guarantees

- **Read-only diagnosis.** `doctor` (including `--check`) never writes to the
  assessed project except for an explicitly requested report `--output`.
- **No project code.** Checks read files as data. NES never runs the project's
  package manager, scripts or other code.
- **No traces.** No configuration, lock or cache file is created in the project.
  `plan` writes its requested document and missing directories, plus `/.nes/` in
  `.gitignore` only with separate confirmation or `--add-to-gitignore`. There is
  no telemetry.
  Explicit `apply` and `install` write only reviewed targets, with no NES marks
  in ordinary project configuration.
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
| 4 | Application confirmation declined; nothing changed. |
| 64 | Usage error (`EX_USAGE`): unknown command, domain, category or option. |
| 130 | Interactive operation interrupted before writing. |

Help and version output go to stdout. Usage errors print a diagnostic and help on
stderr.

## Output

Text output is styled only when the stream is a terminal with color support.
Every populated stdout or stderr stream starts and ends with a blank line,
including help, version, JSON, previews and errors. Explicit output documents
keep their original formatting, and commands that write only a document leave
stdout empty. JSON output remains valid JSON with surrounding whitespace.
Redirected output stays plain, even with `FORCE_COLOR`; `NO_COLOR` disables
styling. In text output, failed SHOULD requirements are labeled `WARN` because
they do not block mandatory compliance.

Runnable command suggestions always use cyan (`\x1b[36m`) on supported terminals;
bright cyan (`\x1b[96m`) is an allowed alternative for stronger contrast. This
convention applies to every command, including future additions. Bold may add
emphasis. Show the complete command on its own line without a prompt prefix for
direct copying. Redirected output and `NO_COLOR` retain plain command text.

## Planned

Registry downloads and caching, and report rendering are planned. See the
[roadmap](https://github.com/brunonardini/nardini-engineering-standards/blob/main/ROADMAP.md).

## License

[MIT](https://github.com/brunonardini/nardini-engineering-standards/blob/main/LICENSE)
