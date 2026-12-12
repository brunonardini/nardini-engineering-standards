# Contributing to NES

This guide explains how the repository is organized, how its parts fit together
and what a contribution needs before it can be merged. To use NES in a project,
read the [README](README.md). For where the project is going, read the
[roadmap](ROADMAP.md). Coding agents also follow [AGENTS.md](AGENTS.md).

## Principles

NES follows Standards as Code, a single source of truth, human and AI
compatibility, model and agent independence, progressive disclosure, and semantic
value over documentation coverage. It favors deterministic enforcement,
automation, independent versioning, reproducibility, idempotency, portability,
interoperability and incremental adoption. Prefer conventions over unnecessary
configuration and simplicity over premature abstraction. NES must comply with the
standards it adopts: CI validates this repository against the TypeScript standard
(`pnpm validate:self`).

## Repository layout

```text
nardini-engineering-standards/
├── .changeset/                 # Release intent and configuration
├── .github/workflows/          # CI, version pull requests, gated publication
├── specs/                      # Disposable development work items
├── specifications/             # Normative Assessment Protocol
├── schemas/v1/                 # Canonical Draft 2020-12 contract structure
├── standards/                  # Canonical Engineering Standards
├── rules/                      # Canonical Agent Rules
├── skills/                     # Canonical Agent Skills
├── quality-gates/              # Canonical quality-gate definitions
├── packages/
│   ├── nes-cli/                # Argument handling and output; nes executable
│   ├── nes-core/               # Programmatic engine and contracts
│   ├── nes-gates/              # Trusted checks, one subpath per domain
│   └── nes-registry/           # Generated distribution of the pillars
├── scripts/                    # Repository validation and release guards
├── AGENTS.md                   # Constraints for coding agents
├── CONTRIBUTING.md
├── README.md
├── RELEASING.md                # Release checklist and automation reference
└── ROADMAP.md
```

## The four pillars

| Pillar | Directory | Responsibility |
| --- | --- | --- |
| Engineering Standards | `standards/` | Normative intent: stable ID, scope, rationale, requirements, recommendations, examples, exceptions and compliance criteria. |
| Agent Rules | `rules/` | Concise mandatory agent constraints that reference standards. |
| Agent Skills | `skills/` | Reusable procedures following the [open Agent Skills specification](https://agentskills.io/specification), loaded on demand. |
| Engineering Quality Gates | `quality-gates/` | Deterministic compliance definitions with explicit results and remediation. |

Standards are the source of engineering intent. Rules, skills and gates reference
stable standard IDs and never duplicate normative text. Name skills after
canonical domain IDs, for example `nes-doctor-typescript`. These pillars are
distributed through `@nardini/nes-registry`.

## Architecture

```mermaid
flowchart LR
  CLI["nes-cli<br/>arguments and output"] --> Core["nes-core<br/>contracts and engine"]
  CLI --> Gates["nes-gates<br/>trusted checks"]
  Gates --> Core
  Registry["nes-registry<br/>pillar content (data)"] -. "--registry path" .-> CLI
```

- **`nes-cli`** owns argument parsing (Commander), help and presentation
  (picocolors), and delegates every domain behavior to the core. Its user-facing
  contract is documented in its [README](packages/nes-cli/README.md).
- **`nes-core`** is the CLI-independent engine: Assessment Protocol contracts and
  validators, project snapshots, Registry loading and verification, check
  execution and report production. See its [README](packages/nes-core/README.md).
  Registry downloads and caching, compatibility, change planning and opt-in
  configuration also belong here.
- **`nes-gates`** implements the trusted checks and applicability conditions of
  every domain, one subpath export per domain (`@nardini/nes-gates/typescript`).
  One package keeps releases and npm trust in one place. A domain moves to its
  own package only when its dependencies justify it, such as native or very large
  tools.
- **`nes-registry`** is generated from the pillars. Its build writes
  `dist/artifacts/`, a sorted `dist/manifest.json` with SHA-256 hashes of the
  original bytes, and the license. Paths use `/`; no timestamps or absolute paths
  enter the manifest; symlinks are rejected; canonical content is never modified.
  Never edit generated content by hand.

Boundaries that keep NES safe and independent:

- No engine package depends on or embeds a Registry version. Registry versions
  are resolved separately from engine versions.
- Registry content only names checks. It never supplies executable code.
- Checks read project files as data and never execute project code. A reading
  that cannot complete is reported as unresolved, never as a pass.

### Consumer constraints

New consumer commands must keep the guarantees the [README](README.md#guarantees)
promises:

- No traces in assessed projects: no configuration, lock, cache or report files
  unless the user asks with `--output` or `--config`. Caches live in the
  operating system cache directory. No telemetry; the network is used only to
  resolve Registry content, and offline mode must work. Explicit `plan`
  generation writes its requested document and missing parent directories, plus
  the project-root `/.nes/` ignore rule only with separate explicit approval.
- `doctor` (including `--check`) stay read-only.
- `plan <domain>` uses the doctor engine and records user selections in an
  Adoption Plan. It asks for a temporary directory, suggests `.nes/`, and writes
  `nes-<canonical-domain>-plan.json` there. `--directory` supplies the directory;
  `--output` supplies the exact path. It never overwrites an existing plan or
  applies its proposals. Missing directories and documents use private permissions
  where supported. Directory ancestors must not traverse symbolic links.
  Without a terminal, require explicit selections when actions are available.
  Skills and rules have explicit
  host and scope targets, with user scope recommended and the unattended default.
  Discover choices by computing read-only proposals; list only choices with valid
  file changes in the selected scope. With no actions, report assessed compliance
  and pending reviews and write no plan. An empty selection writes a document
  only with explicit `--output`. Check occupied output paths after discovery and
  before action selection; never overwrite an existing file.
  Validate `.nes/` against the project `.gitignore` during `plan`. Offer to add
  `/.nes/` with separate confirmation or `--add-to-gitignore`; preserve existing
  content and newline style, do not duplicate effective ignore rules, and restore
  prior content if saving fails. No command stages or commits consumer files.
  Warn that editing `.gitignore` itself needs a commit before clean-tree apply.
  `apply` never repairs `.gitignore` or exempts staged changes from dirty checks.
- `apply <plan>` and `install <type> <artifact-id>` add no NES marks to
  ordinary configuration (banners, comments, fields, `@nardini/*` dependencies,
  hooks), follow project conventions and produce minimal, idempotent diffs.
  Installing selected agent artifacts is explicit. They preview and confirm, support `--yes` and
  `--dry-run`, refuse a dirty working tree or a project without Git unless
  `--force` is given, and exit 4 when the user declines. They never wait for input
  without a terminal.
- Application previews list every affected file with its operation, grouped by
  resolved project or user destination. Use green `+ CREATE`, cyan `~ MODIFY`
  and red `- DELETE` markers; labels remain understandable without color.
  Show unique relevant limitations before confirmation, expose the complete diff
  through `--diff`, and present manual instructions after successful application.
- NES never runs the project's package manager or other project code. Plans
  describe manifest edits and leave dependency installation to the user.
- Registry content is fetched as the `@nardini/nes-registry` npm tarball over
  HTTPS without executing npm, and verified (npm integrity, manifest hashes,
  extraction containment) before it is cached.
- The CLI performs every deterministic check without API keys or LLMs. Agent
  skills consume its JSON report, investigate only semantic requirements and
  heuristic candidates, and emit derived reports that the CLI validates.

### CLI conventions

- Running `nes` without arguments prints help. Help and version go to stdout and
  exit 0.
- Invalid invocations exit 64 (`EX_USAGE`) with a diagnostic and help on stderr,
  distinct from operational failure (1), non-compliance (2) and undetermined
  compliance (3). Unknown domains and categories are usage errors.
- Style output only when the stream is a terminal with color support. Redirected
  output stays plain, even with `FORCE_COLOR`; `NO_COLOR` disables styling.
- Always style runnable command suggestions in CLI output with cyan
  (`\x1b[36m`, using `colors.cyan`). Bright cyan (`\x1b[96m`) is an allowed
  alternative when stronger contrast is needed. Apply this convention across
  commands, including future commands. Bold may reinforce the call to action.
  Put the complete command on its own line without a prompt prefix, so users can
  copy it directly. Follow the terminal and `NO_COLOR` policy above.
- Unimplemented commands fail honestly instead of pretending to work.
- Interactive planning uses
  [`@inquirer/prompts`](https://github.com/SBoudrias/Inquirer.js) as a CLI
  dependency. Every prompt needs an equivalent flag for unattended runs, explicit
  cancellation and missing-input behavior, and no prompt may start without an
  interactive terminal.

## Assessment Protocol

[`specifications/`](specifications/README.md) holds the permanent normative
protocol, and `schemas/v1/` its canonical Draft 2020-12 structure. Keep
specifications self-contained, without work-item language or implementation
status.

To change a contract:

1. Edit the schema and its normative semantics together.
2. Run `pnpm generate:contracts` to regenerate
   `packages/nes-core/src/generated/`; never edit generated files.
3. Run `pnpm validate:contracts` and the normal checks.
4. Update the normative fixtures and tests.

Keep structural validation, cross-object semantics and pure aggregation separate.
Report execution status does not imply mandatory compliance. Treat YAML,
catalogs, reports and repository content as untrusted data: bound parsing, reject
unsafe keys and paths, and never resolve remote schemas or execute
Registry-provided commands.

`specs/` holds disposable work items. Version one with its implementation, delete
it when the work is complete, and never link to it from anywhere else;
`pnpm validate:repository` enforces this. Move durable outcomes into
specifications, documentation or code.

## Development setup

| Concern | Choice |
| --- | --- |
| Runtime | Node.js 26.14.0 LTS for development (pinned); published packages accept Node.js 24 or later |
| Package manager | pnpm 12.26.0 (pinned) with Workspaces and Catalogs |
| Language | TypeScript 5.9.3, strict, ESM with NodeNext |
| Tasks | Turborepo |
| Quality | ESLint Flat Config, typescript-eslint, TSDoc syntax validation, Vitest |
| Releases | Changesets, independent SemVer, npm |
| CI/CD | GitHub Actions |

Install Node.js with [nvm](https://github.com/nvm-sh/nvm) and pnpm with the
[official instructions](https://pnpm.io/installation). pnpm enforces both versions
with `engineStrict`, so installation fails on any other version.

```bash
nvm install
nvm use
pnpm install --frozen-lockfile
```

TypeScript 5.9.3 is pinned within typescript-eslint's supported range (including
the TSDoc plugin's `>=4.8.4 <6.0.0` constraint). Before upgrading a tool, verify
its official compatibility requirements and update the catalog and lockfile
together.

### Local code graph (Graphify)

[Graphify](https://github.com/Graphify-Labs/graphify) is optional tooling for
exploring code relationships in this repository. Its Python package is named
`graphifyy`; the executable is `graphify`. Install it separately from the pnpm
workspace with Python 3.10+ and [uv](https://docs.astral.sh/uv/):

```bash
uv tool install graphifyy==0.9.129
```

On Windows, run these commands in WSL from the Linux checkout path. The setup
was verified with Graphify 0.9.129. Project skills and their references are
versioned in `.codex/skills/graphify/` and `.claude/skills/graphify/`, so both
Codex and Claude Code can discover `/graphify` after checkout.

To refresh the bundled skills after upgrading Graphify, run from the repository
root:

```bash
graphify install --platform codex --project
graphify install --platform claude --project
```

Review the resulting diff. These installers also write assistant hook settings
and append generic guidance to `AGENTS.md`. Keep the repository's curated
**Local code graph** section instead of the generated `## graphify` and
`# graphify` blocks, which assume graphs may be committed. Hook settings in
`.codex/hooks.json` and `.claude/settings.json` are versioned alongside the skills;
installer backups stay ignored by Git. This is development tooling outside the
NES pillars.

The hooks require `graphify` on the assistant process's PATH. Claude Code runs
`graphify hook-guard search` before Bash/Grep and `graphify hook-guard read`
before Read/Glob; `graphify hook-guard compact` resets guidance after context
compaction. These are advisory hooks, without strict mode. The Codex
`graphify hook-check` command is a compatibility no-op in Graphify 0.9.129;
Codex uses `AGENTS.md` and its skill for graph navigation guidance. These
assistant hooks do not install Git hooks or background watchers.

Build or refresh the graph from the repository root without API keys or LLM
calls:

```bash
graphify extract . --code-only
graphify cluster-only . --no-label
graphify query "registry"
graphify explain "loadRegistry"
```

Repeat extraction and clustering after code changes. `graphify-out/` contains
the graph, report, visualization and caches; open `graphify-out/graph.html` to
explore it visually. That directory and root `.graphify_*.json` scratch files
are ignored by Git and can be recreated locally. Do not commit them or install
Git hooks or background watchers as part of shared setup.

Code-only extraction does not capture the normative meaning of standards or
documentation. Check graph findings against current source and canonical
standards. Semantic extraction and community labeling can invoke LLM backends;
sending repository content to a model requires separate explicit authorization.
Graphify is not a NES dependency, quality gate, CI step or release artifact.

### Commands

| Command | Behavior |
| --- | --- |
| `pnpm build` | Build engine packages in dependency order and generate the Registry. |
| `pnpm lint` | Lint source, tests and scripts; reject invalid TSDoc syntax. |
| `pnpm typecheck` | Strictly check TypeScript source and tests. |
| `pnpm test` | Build prerequisites and run package tests with Vitest. |
| `pnpm test:scripts` | Run repository release safety tests. |
| `pnpm test:runtime` | Exercise the prebuilt packages on the current Node.js; requires a build. |
| `pnpm generate:contracts` | Regenerate TypeScript contracts from the local schemas. |
| `pnpm validate:contracts` | Reject stale generated contracts without rewriting them. |
| `pnpm validate:registry` | Build the Registry and verify its integrity, uncached. |
| `pnpm validate:repository` | Check repository boundaries, independent release configuration and links to work items. |
| `pnpm validate:self` | Run `nes doctor typescript --check` on this repository; requires a build. |
| `pnpm changeset` | Record release intent interactively. |
| `pnpm version-packages` | Apply versions and changelogs; writes files. Normally run by CI. |

After a build, run the local CLI against the local Registry:

```bash
node packages/nes-cli/dist/index.js --help
node packages/nes-cli/dist/index.js doctor ts --registry packages/nes-registry/dist
node packages/nes-cli/dist/index.js requirements show TS-DOC-005 --registry packages/nes-registry/dist
```

### Builds and caching

Turborepo schedules dependency-aware builds and caches local results. Registry
build and test inputs include the canonical pillar directories, so a content
change invalidates the Registry without invalidating engine builds. Keep those
inputs in task-specific cache keys, and declare real outputs and dependency order.
Integrity checks and release operations are never cached. Remote caching is
optional and unconfigured.

Engine builds start from an empty `dist/` and publish no source maps. The core
build verifies generated contracts, compiles, and copies schemas and the license in
sequence. Engine `prepack` scripts only refuse to pack without `dist/`, because
packing runs in parallel; the Registry's `prepack` regenerates its content.

## Writing code and documentation

- Write source, comments, documentation and commit messages in English.
- Keep types strict and APIs expressive.
- Use TSDoc to explain non-obvious contracts, invariants, business rules,
  constraints, side effects and exceptional behavior. Explain intent instead of
  restating names, types or implementation. Do not add comments to every
  declaration or chase documentation coverage.
- Update comments and documentation together with behavior.
- Do not add speculative packages, adapters, schemas, frameworks or abstractions.

## Testing

Test executable behavior and failure paths, including artifact determinism,
integrity, stale output and unsupported CLI invocations. Use isolated temporary
fixtures. Never publish packages to validate a change.

## Releases

Each package has its own SemVer version and changelog; Changesets `fixed` and
`linked` groups stay empty. Every pull request that changes a published package
includes a changeset (`pnpm changeset`):

| Change | Release |
| --- | --- |
| `standards/`, `rules/`, `skills/` or `quality-gates/` | `@nardini/nes-registry` (CI enforces this) |
| Protocol or engine behavior | `@nardini/nes-core` |
| Check behavior | `@nardini/nes-gates`, and the CLI that ships it |
| CLI behavior | `@nardini/nes-cli` |
| A package README | That package |
| Root documentation, workflows, scripts | No release |

Registry-only changes never release the CLI. Internal dependency ranges are
updated when a dependency is released.

Merging to `main` publishes nothing: it opens or updates a **Release NES
packages** pull request. Publication is a manual, owner-only process described in
[RELEASING.md](RELEASING.md).

## Pull request checklist

1. Read the applicable instructions and existing files; preserve unrelated
   changes.
2. Identify the affected pillars, packages and standards. Separate implemented
   behavior from proposals.
3. Keep standards, derived artifacts, scripts and documentation consistent.
4. Run each relevant check. For foundation changes, run all of them individually:

   ```bash
   pnpm install --frozen-lockfile
   pnpm lint
   pnpm typecheck
   pnpm test
   pnpm test:scripts
   pnpm build
   pnpm validate:registry
   pnpm validate:repository
   pnpm validate:self
   ```

5. Review the diff for unrelated edits, secrets, broken references, unsupported
   claims, generated content and accidental overwrites.
6. Add the required changesets.
7. In the pull request, report the changes, the checks you ran, any skipped
   checks or limitations, and what still needs human review.

A contribution is done when its requirements are clear, implementation and
documentation agree, the relevant checks actually passed (or their limitations are
explicit), and the diff is reviewable.
