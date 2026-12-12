# Nardini Engineering Standards

**Engineering excellence, by design.**

Nardini Engineering Standards (NES) is a living collection of software engineering
standards, rules, skills, and automated quality gates for human and AI-driven
development. It is a Standards as Code ecosystem: engineering expectations become
versioned, distributable, executable, and verifiable assets.

Teams often maintain guidance separately from tools and checks. That separation
allows inconsistent adoption, duplicated instructions, and undetected drift. NES
applies Infrastructure as Code's declared desired state and reproducibility, and
Policy as Code's explicit requirements and repeatable evaluation, to engineering
practice. It remains independent of AI models, providers, coding agents, and IDEs.
Human judgment remains necessary where compliance cannot be determined reliably.

> NES is in early development (0.x). The TypeScript standard is the first domain,
> and reviewed plans can be applied explicitly. See the
> [roadmap](ROADMAP.md).

## How it works

Each standard is distributed through four pillars:

| Pillar | Responsibility |
| --- | --- |
| Engineering Standards | Normative intent, rationale, requirements, recommendations, and evidence criteria. |
| Agent Rules | Concise, scoped mandatory instructions for coding agents, derived from standards. |
| Agent Skills | Reusable procedures for agents, loaded on demand ([Agent Skills specification](https://agentskills.io/specification)). |
| Engineering Quality Gates | Deterministic compliance checks with explicit results and remediation. |

The `nes` CLI assesses a project against a standard. It decides every
requirement that can be checked deterministically, without API keys or LLMs.
Requirements that need judgment, such as whether a comment explains intent, are
left for review by an agent skill or a person, and are never reported as passed.

## Quick start

Install the CLI and the Registry, which holds the standards. Node.js 24 or later
is required.

```bash
npm install --global @nardini/nes-cli @nardini/nes-registry
```

The CLI does not download the Registry yet, so point `--registry` at the installed
package:

```bash
export NES_REGISTRY="$(npm root --global)/@nardini/nes-registry/dist"
```

Diagnose a project from its root directory:

```bash
nes doctor typescript --registry "$NES_REGISTRY"
```

```text
NES doctor: typescript 1.0.0 (Registry 0.2.0, engine 0.3.0)
Mandatory compliance: compliant
Requirements: 17 total, 14 passed, 0 failed, 0 not applicable, 3 unresolved
Findings: 0 violations, 0 candidates

documentation
  PASS   TS-DOC-001  MUST   Valid TSDoc syntax
  PASS   TS-DOC-002  MUST   Parameter tags match declarations
  PASS   TS-DOC-003  SHOULD Deprecations explain the alternative or reason
  REVIEW TS-DOC-004  SHOULD No redundant documentation
  ...
```

## Usage

```bash
# Read-only diagnosis; exits 0 even with violations
nes doctor ts --registry "$NES_REGISTRY"

# Enforce mandatory requirements, for example in CI
nes doctor ts --check --registry "$NES_REGISTRY"

# Assess a single category
nes doctor ts --category compiler --registry "$NES_REGISTRY"

# Write the canonical JSON Diagnostic Report to a file
nes doctor ts --format json --output nes-report.json --registry "$NES_REGISTRY"

# Choose adoption changes and a temporary plan directory (suggested: .nes/)
nes plan ts --registry "$NES_REGISTRY"

# Discover choices, then generate a plan without interaction
nes plan ts --list --registry "$NES_REGISTRY"
nes plan ts --include TS-CMP-001 --include libraries --registry "$NES_REGISTRY"

# Preview a saved plan, then explicitly apply it
nes apply .nes/nes-typescript-plan.json --dry-run --registry "$NES_REGISTRY"
nes apply .nes/nes-typescript-plan.json --yes --registry "$NES_REGISTRY"

# Install one TypeScript artifact through the same preview and approval flow
nes install skill nes-doctor-typescript --host codex --registry "$NES_REGISTRY"
nes install library typescript --registry "$NES_REGISTRY"

# Read what a requirement asks for
nes requirements list ts --registry "$NES_REGISTRY"
nes requirements show TS-DOC-005 --registry "$NES_REGISTRY"
```

`nes doctor --check` exits 2 when mandatory requirements are not compliant and 3 when
compliance cannot be determined. The [CLI reference](packages/nes-cli/README.md)
lists every command, option and exit code.

`nes report validate` checks a Diagnostic Report, including reports extended by
an agent with semantic assessments.

`plan` uses the same diagnosis and lets you select compiler settings, module
settings, lint configuration, development dependencies, skills and rules. It works
with existing TypeScript projects and projects adopting TypeScript. It writes an
[Adoption Plan](specifications/adoption-plan.md), never applies its changes, and
never overwrites an existing plan. Existing executable lint configurations and
source documentation requiring judgment remain explicit review items.
Only choices that produce applicable file changes are offered, including in
`--list`. Requirements already satisfied, installed artifacts and unsupported or
conflicting edits are omitted. When no actions remain, `plan` reports the assessed
compliance and pending reviews, exits successfully and writes no plan. Selecting
no actions also writes no default document; an explicit `--output` can request an
empty selection document when actions are available. Missing automatic edits do
not establish compliance with unresolved requirements.
Interactive planning asks for a temporary directory and suggests `.nes/`.
Unattended runs use `.nes/` or an explicit `--directory`; `--output` specifies
the exact file instead. When the project's `.nes/` is not ignored, `plan` offers
to add `/.nes/` to `.gitignore`. This separate edit requires confirmation or
`--add-to-gitignore`. Commit that ignore change before applying without `--force`;
staged changes still count as a dirty tree. A directory outside the project
avoids placing the plan in the working tree. Neither command stages files.
After generation, `plan` suggests `nes apply` with the saved filename. `apply`
validates the plan and current file hashes, lists files with create/modify/delete
markers, and asks for confirmation. Use `--diff` to include the complete diff.
`install skill|rule|library <artifact-id>` creates an in-memory
plan for one TypeScript artifact and uses the same application flow.
Both support `--yes`, `--dry-run`, `--diff` and `--force`. Manual instructions
appear after successful application. A clean Git working tree is
required unless `--force` explicitly accepts dirty or non-Git state. A generated
plan inside the project is itself untracked until committed or ignored. Force
never bypasses validation, file hashes or path containment. Dependency installs
and lockfile updates remain manual instructions. No project code is executed.

## Available standards

| Domain | Alias | Requirements |
| --- | --- | --- |
| [TypeScript](standards/typescript/README.md) | `ts` | 17, across documentation, compiler, modules and linting |

## Guarantees

- **No traces in your project.** NES creates no configuration, lock, cache or
  report file in the project. Reports are written only to the path you pass with
  `--output`. Selecting actions with `plan` writes `.nes/nes-<domain>-plan.json`, or
  the chosen `--output`, containing proposed changes only. No document is written
  when no actions are available.
  The only additional planning write is the explicitly approved `/.nes/` rule
  in `.gitignore`. Plans and their temporary directories are retained for review.
  Explicit `apply` and `install` write only their reviewed targets, without NES
  marks in ordinary configuration, and restore prior contents on write failure.
- **Read-only assessments.** `doctor` (including `--check`) never modifies the project.
- **No project code runs.** Checks read files as data. NES never runs your
  package manager, scripts or other project code.
- **No telemetry.** The network is used only to obtain standards.
- **Honest results.** Anything NES cannot decide reliably is reported as
  unresolved and left for an agent or a person to review.
- **Agent-friendly.** Agent skills, starting with `nes-doctor-typescript`, read the
  CLI's JSON report and investigate only what needs judgment. The CLI validates
  the reports they produce with `nes report validate`.

## Packages

| Package | Purpose |
| --- | --- |
| [`@nardini/nes-cli`](packages/nes-cli/README.md) | The `nes` command. |
| [`@nardini/nes-registry`](packages/nes-registry/README.md) | Standards, rules, skills and gate definitions. |
| [`@nardini/nes-core`](packages/nes-core/README.md) | Programmatic engine and [Assessment Protocol](specifications/README.md) contracts. |
| [`@nardini/nes-gates`](packages/nes-gates/README.md) | Trusted checks for each standard domain. |

Each package is versioned independently.

## Learn more

- [ROADMAP.md](ROADMAP.md): mission, vision, and what comes next.
- [CONTRIBUTING.md](CONTRIBUTING.md): how the project is organized and how to
  contribute.
- [Local code graph](CONTRIBUTING.md#local-code-graph-graphify): optional Graphify
  setup for contributors; generated graphs stay local and are ignored by Git.
- [specifications/](specifications/README.md): the Assessment Protocol.

## License

[MIT](LICENSE), copyright 2026 Bruno Nardini.
