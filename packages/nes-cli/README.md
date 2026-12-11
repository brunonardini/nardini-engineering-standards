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
| `nes validate <domain>` | Same diagnosis, enforcing mandatory (MUST) requirements. Exits 2 when non-compliant and 3 when compliance is undetermined. |
| `nes requirements list <domain>` | List the requirements of a domain. |
| `nes requirements show <ids...>` | Show requirements with their strategies and semantic guidance. |
| `nes report validate <report>` | Validate a Diagnostic Report; with `--original`, validate a derived report against the report it extends. |
| `nes version`, `nes --version` | Report the engine version. |

Options:

- `--registry <path>`: Registry directory containing `manifest.json` and
  `artifacts/`. Required by every command that reads standards.
- `--category <category>`: restrict `doctor`, `validate` and
  `requirements list` to a requirement category. Repeatable.
- `--format text|json`: `json` prints the canonical Diagnostic Report (or the
  requirement definitions).
- `--output <path>`: write the report to this file instead of stdout.

Running `nes` without arguments prints help.

## Guarantees

- **Read-only.** `doctor` and `validate` never write to the assessed project. The
  only file ever written is the explicit `--output` path.
- **No project code.** Checks read files as data. NES never runs the project's
  package manager, scripts or other code.
- **No traces.** No configuration, lock or cache file is created in the project.
  There is no telemetry.
- **Honest results.** A check that cannot read what it needs reports an
  unresolved result, never a pass. Semantic requirements stay unresolved until an
  agent or a person reviews them.

## Exit codes

| Code | Meaning |
| --- | --- |
| 0 | Success; for `validate`, mandatory requirements are compliant. |
| 1 | Operational failure, such as an unreadable Registry or an invalid report. |
| 2 | `validate`: mandatory requirements are not compliant. |
| 3 | `validate`: compliance could not be determined. |
| 64 | Usage error (`EX_USAGE`): unknown command, domain, category or option. |

Help and version output go to stdout. Usage errors print a diagnostic and help on
stderr.

## Output

Text output is styled only when the stream is a terminal with color support.
Redirected output stays plain, even with `FORCE_COLOR`; `NO_COLOR` disables
styling. In text output, failed SHOULD requirements are labeled `WARN` because
they do not block mandatory compliance.

## Planned

Registry downloads and caching, `install`, `fix`, `apply`, report rendering and
agent skill installation are planned. See the
[roadmap](https://github.com/brunonardini/nardini-engineering-standards/blob/main/ROADMAP.md).

## License

[MIT](https://github.com/brunonardini/nardini-engineering-standards/blob/main/LICENSE)
