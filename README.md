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

## Status

This repository contains the technical foundation, with no public NES releases:

- A pnpm/Turborepo workspace with strict TypeScript, ESM, ESLint Flat Config,
  TSDoc syntax checks, Vitest, and independent Changesets versioning.
- Versioned assessment contracts, generated TypeScript, offline structural and
  semantic validation, candidate resolution and derived-report integrity.
- The TypeScript Engineering Standard (`typescript`, alias `ts`): 17 requirements
  across documentation, compiler, modules and linting, with agent rules, the
  `nes-doctor-typescript` skill and quality-gate definitions.
- An engine and CLI with `nes doctor`, `nes validate`, `nes requirements` and
  `nes report validate`, reading Registry content from a local directory, and
  the TypeScript checks of `@nardini/nes-gates`.
- Deterministic Registry packaging of the four canonical pillar directories,
  a SHA-256 manifest, and read-only distribution verification.
- CI validation and release PR automation, with publication disabled by default.

Registry downloads, installation, automatic fixes, plan application, report
rendering and skill installation are planned. This repository validates itself
against the TypeScript standard in CI (`pnpm validate:self`).

## Four pillars

| Pillar | Canonical directory | Responsibility |
| --- | --- | --- |
| Engineering Standards | `standards/` | Normative intent, rationale, requirements, recommendations, and evidence criteria. |
| Agent Rules | `rules/` | Concise, scoped mandatory instructions derived from standards. |
| Agent Skills | `skills/` | Reusable procedures, loaded on demand through progressive disclosure. |
| Engineering Quality Gates | `quality-gates/` | Deterministic compliance checks with explicit results and remediation. |

Standards are the source of engineering intent. Rules, skills, and gates reference
stable standard identifiers rather than duplicating normative text. Skills follow
the [open Agent Skills specification](https://agentskills.io/specification).
Repository development gates are distinct from future consumer quality gates.

## Principles

NES follows Standards as Code, a single source of truth, human and AI compatibility,
model and agent independence, progressive disclosure, and semantic value over
documentation coverage. It favors deterministic enforcement, automation,
independent versioning, reproducibility, idempotency, portability, interoperability,
and incremental adoption. Prefer conventions over unnecessary configuration and
simplicity over premature abstraction. NES must comply with the standards it adopts.

## Architecture

The **NES Engine** contains `packages/nes-cli`, `packages/nes-core` and
`packages/nes-gates`. The CLI owns argument handling and presentation, delegating domain
behavior to the core. The core exposes engine version metadata, Assessment
Protocol v1 contracts (including Change Plan validation and diffs), offline
validators, registry-context checks and pure aggregation, plus the doctor
engine: read-only project snapshots that honor `.gitignore`, Registry loading
with SHA-256 verification, requirement selection, applicability, execution of
registered checks and validated report production. Future Registry downloads
and caching, compatibility, change planning for installation and fixes, and
opt-in configuration belong in the core. The core must remain independent of
CLI concerns.

**NES Gates**, `packages/nes-gates`, implements the trusted checks and
applicability conditions of every domain with pinned tools, one subpath export
per domain (`@nardini/nes-gates/typescript`). One package keeps releases and npm
trust configuration in one place; the CLI depends on all domains anyway. A
domain moves to its own package only when its dependencies justify it. The CLI
depends on the package at a fixed version. Registry content only names checks; it never
supplies executable code, and checks never execute project code.

The **NES Registry**, `packages/nes-registry`, distributes canonical pillar content.
Its build produces `dist/artifacts/`, a sorted `dist/manifest.json`, and the MIT
license. Paths use `/`; hashes cover original file bytes; no timestamps or absolute
paths enter the manifest. Builds replace generated output, reject symlinks, and
never modify canonical content. `prepack` regenerates content before packing.
The manifest is an internal packaging format, not a finalized consumer contract.

The CLI and core do not depend on the Registry. Future consumer operations must
resolve Registry versions separately from engine versions. Executable quality
gates may receive independent packages when their requirements justify them.

### Package naming

The requested unscoped `nes-core` name was already occupied on npm when checked on
December 6, 2026. This bootstrap therefore uses the provisional consistent names
`@nardini/nes-cli`, `@nardini/nes-core`, and `@nardini/nes-registry`. Their registry
lookups returned 404; that does not prove ownership or reserve the names. Confirm
scope ownership and naming before enabling publication. The executable stays `nes`.

## Assessment Protocol v1

The [normative specifications](specifications/README.md) define four contracts:

- **Engineering Requirement**: canonical YAML obligations, applicability and
  deterministic, heuristic or semantic strategies. The supporting domain catalog
  indexes requirement files without duplicating them.
- **Assessment Result**: one strategy and scope, with evidence, findings, evaluator
  provenance and explicit coverage.
- **Diagnostic Report**: selected requirements and assessment plan, discovery,
  versions, preserved results, recomputed coverage and mandatory compliance.
- **Change Plan**: the complete final content of each file an `install` or `fix`
  intends to create, modify or delete, with prior-content hashes, requirement and
  finding traceability, and instructions left to the user.

Draft 2020-12 JSON Schemas in `schemas/v1/` generate the TypeScript exports of
`@nardini/nes-core`. `validateStructure` rejects malformed and unsupported data.
`parseContractYaml` accepts at most 1 MiB of core YAML with unique keys, 20 alias
expansions and depth 64; `parseContractJson` bounds report input (64 MiB by
default, configurable). `validateRequirement`, `validateAssessment` (which
requires the canonical requirement), `validateCatalogs` and `validateReport`
check behavioral and cross-object invariants; `selectRequirements` reports unknown
IDs as diagnostics. `aggregateReport` computes summary and strategy coverage from
valid declarations with indexed lookups, so reports with tens of thousands of
scopes stay fast; scope discovery remains a producer declaration.
`validateChangePlan` checks Change Plan operations, hashes, size limits, path
collisions and traceability, and, with supplied context, requirement references,
source-report findings, preconditions and line-ending preservation.
`diffChangePlan` derives the deterministic unified diff shown before applying a
plan. Schemas are
compiled on first validation, so importing the engine performs no file access.
Diagnostics include paths and codes. Missing original or canonical context produces
explicit warnings, without claiming provenance or snapshot verification.

The core build uses `run-s` from `npm-run-all2` to run contract verification,
`dist/` cleanup, TypeScript compilation, schema copying and license copying in
sequence, stopping on failure. Engine builds always start from an empty `dist/`
and publish no source maps, so packed tarballs contain only current output. Turborepo continues to coordinate builds across packages.

Schemas ship with core, with no network resolution or Registry package dependency.
Contract version 1.0.0, engine package version, Registry version and domain standard
versions are independent. Examples in fixtures are illustrative, including Python;
no production TypeScript standard or check is installed. Edit schemas and normative
semantics together, regenerate types, and run `pnpm validate:contracts` plus the
normal quality gates. Tests validate normative examples against fixture data.
No Doctor execution, AI integration, registry fetching, plan production or plan
application is implemented.

## Technology and repository layout

| Concern | Choice |
| --- | --- |
| Runtime and package manager | Development: Node.js 26.14.0 LTS, pnpm 12.26.0 (pinned); published packages: Node.js 24 or later |
| Language and modules | TypeScript 5.9.3, strict mode, ESM/NodeNext |
| CLI arguments and presentation | Commander, picocolors |
| Workspace and tasks | pnpm Workspaces and Catalogs, Turborepo |
| Quality | ESLint, typescript-eslint, TSDoc syntax validation, Vitest |
| Versioning and distribution | Changesets, independent SemVer, npm (not yet published) |
| CI/CD | GitHub Actions |
| License | MIT |

TypeScript 5.9.3 is deliberately within typescript-eslint's supported range
(including the TSDoc plugin's transitive `>=4.8.4 <6.0.0` constraint), rather than the newer incompatible TypeScript majors. Exact
direct tool versions and transitive resolutions are recorded in the workspace
catalog and lockfile. Registry packaging uses Node's standard library.

```text
nardini-engineering-standards/
├── .changeset/                  # Independent release intent and configuration
├── .github/workflows/           # CI, release PRs, gated manual publication
├── specs/                      # Disposable development work items
├── specifications/             # Normative assessment protocol
├── schemas/v1/                 # Canonical Draft 2020-12 structure
├── standards/                  # Canonical Engineering Standards
├── rules/                      # Canonical Agent Rules
├── skills/                     # Canonical Agent Skills
├── quality-gates/              # Canonical consumer gate content
├── packages/
│   ├── nes-cli/                # Argument handling and output; nes executable
│   ├── nes-core/               # Programmatic engine and contracts
│   ├── nes-gates/              # Trusted checks, one module per domain
│   └── nes-registry/           # Generated distribution of canonical artifacts
├── scripts/                    # Repository validation and release guards
├── AGENTS.md
├── README.md
├── LICENSE
├── .editorconfig
├── .gitignore
├── .node-version
├── .nvmrc
├── eslint.config.js
├── tsconfig.base.json
├── package.json
├── pnpm-workspace.yaml
├── pnpm-lock.yaml
└── turbo.json
```

## Development

Development always uses the pinned Node.js **26.14.0** through
[nvm](https://github.com/nvm-sh/nvm) and `.nvmrc`; pnpm enforces it with
`engineStrict`, so installation fails on any other version. Install
**pnpm 12.26.0** using the
[official pnpm installation instructions](https://pnpm.io/installation).
From the repository root:

```bash
nvm install
nvm use
pnpm install --frozen-lockfile
pnpm validate:contracts
pnpm lint
pnpm typecheck
pnpm test
pnpm test:scripts
pnpm build
pnpm validate:registry
pnpm validate:repository
```

Published packages accept Node.js 24 or later. CI builds with the pinned version,
then runs `pnpm test:runtime` (`scripts/smoke-packages.mjs`) on Node.js 24 against
the prebuilt packages, without pnpm or the TypeScript toolchain.

| Command | Behavior |
| --- | --- |
| `pnpm generate:contracts` | Regenerate checked-in TypeScript contracts from local schemas. |
| `pnpm validate:contracts` | Reject stale generated types without rewriting them. |
| `pnpm build` | Build engine packages in dependency order and generate the Registry. |
| `pnpm lint` | Lint source, tests, and scripts; reject invalid TSDoc syntax. |
| `pnpm typecheck` | Strictly check TypeScript source and tests. |
| `pnpm test` | Build prerequisites and run package tests with Vitest. |
| `pnpm test:scripts` | Run repository release safety tests. |
| `pnpm test:runtime` | Exercise prebuilt core and CLI on the current Node.js; requires a prior build. |
| `pnpm validate:registry` | Build the Registry and verify its integrity without caching the check. |
| `pnpm validate:repository` | Check repository boundaries, independent release configuration, and that nothing links to disposable work items. |
| `pnpm validate:self` | Run `nes validate typescript` on this repository with the built Registry; requires a prior build. |
| `pnpm changeset` | Record affected packages and release intent interactively. |
| `pnpm version-packages` | Apply pending version changes and package changelogs; modifies files. |

After building, exercise the local CLI with:

```bash
node packages/nes-cli/dist/index.js --help
node packages/nes-cli/dist/index.js doctor ts --registry packages/nes-registry/dist
node packages/nes-cli/dist/index.js requirements show TS-DOC-005 --registry packages/nes-registry/dist
```

`doctor` and `validate` assess the current directory. `--registry <path>` is
required until Registry downloads exist. Use `--category` to select categories,
`--format json` for the canonical Diagnostic Report and `--output <path>` to
write it to a file; nothing else is ever written. Planned commands exit 64.
No public installation command is provided because the packages are unreleased.

### CLI implementation

Use [Commander](https://github.com/tj/commander.js) in `packages/nes-cli` for
argument parsing, subcommands, generated help, and usage diagnostics. Running
`nes` without arguments prints help; `nes --version` and `nes version` report the
engine version and unresolved Registry. Invalid invocations exit 64 (`EX_USAGE`)
with Commander diagnostics and help on stderr, distinct from operational failure
(1), non-compliance (2) and undetermined compliance (3). Help and version output go to stdout and exit 0.
Unknown domains and categories are usage errors. Text output labels failed SHOULD
requirements as WARN, because they do not block mandatory compliance.

Use [picocolors](https://github.com/alexeyraspopov/picocolors) for presentation:
the engine version is highlighted and usage errors are red when the corresponding
output stream is a terminal with color support. Redirected output stays plain,
even with `FORCE_COLOR`; setting `NO_COLOR` disables styling. Keep domain behavior
in `nes-core`, independent of these CLI libraries.

When implementing the first interactive flow, use
[`@inquirer/prompts`](https://github.com/SBoudrias/Inquirer.js) for questions,
selections, and confirmations. Add it as a CLI dependency at that time; it is not
installed yet. Provide equivalent flags for unattended execution, and do not
start prompts without an interactive terminal. Define cancellation and missing
input behavior explicitly so CI and agent invocations cannot hang waiting for
answers.

Turborepo schedules dependency-aware builds and parallel package tasks and caches
local results. Registry build and test inputs explicitly include the canonical
pillar directories; a content change invalidates the relevant cache without
invalidating all engine builds. Builds emit `dist/`; type checks and tests emit no
artifacts. Integrity validation is uncached and read-only. The aggregate development
command may regenerate build output. Remote caching is optional and unconfigured.
ESLint currently runs once at the root; it does not require a per-package wrapper.

## Independent releases

Each package has its own SemVer version and changelog. Changesets `fixed` and
`linked` groups are empty. Internal `workspace:^` dependencies are updated when
required; Registry content does not create an engine dependency. Changes affecting
published pillar content require a Registry changeset. CI checks for this on PRs.
Changes only to repository documentation do not require package releases unless
they alter distributed content (pillar READMEs are distributed).

Main-branch pushes run validation and Changesets release PR automation. A release
PR applies only pending version increments and generates package changelogs.
Versioning, building, validation, and publication are separate operations. A merge
does not publish packages. GitHub must allow Actions to create pull requests for
the version workflow to operate.

Release delivery uses npm staging with OIDC. It never approves packages or makes
staged versions publicly installable. Only the npm maintainer can approve them
with 2FA. The GitHub owner is `brunonardini`; the npm owner is `megatroom`.

1. Protect the GitHub `npm` environment: list only `brunonardini` as required
   reviewer, allow only the `main` branch, and disable administrator bypass.
   Leave self-review prevention off so the sole owner can approve their own dispatch.
   Keep write/admin access limited to the owner and protect `main` with PRs and CI.
2. Configure each package's [npm trusted publisher](https://docs.npmjs.com/trusted-publishers/)
   for `brunonardini/nardini-engineering-standards`, workflow `release.yml`,
   environment `npm`. Allow staging only; disable direct publishing and unneeded
   dist-tag permissions. Require 2FA and disallow traditional publishing tokens.
   The owner reports creating the `nardini` npm organization; package permissions
   and trusted publisher settings still require verification in npm.
3. Configure initial package ownership before the first OIDC release. New packages
   can be registered through [npm staging](https://docs.npmjs.com/staged-publishing/)
   using an interactive local login and inspected tarballs; npm creates a public
   placeholder, while the staged contents await approval. Use pnpm to pack the
   workspace so internal dependency ranges are rewritten. Never create dummy releases
   merely to test authentication. Initial local stages do not prove CI provenance.
4. After verifying ownership, protected environments, and publishing permissions,
   set the repository Actions variable `NES_PUBLISH_ENABLED=true`. Do not add an
   `NPM_TOKEN`. The pinned Node distribution supplies npm 11.21.3; npm staging
   requires npm 11.15.0 or later.
5. Merge the version PR, then manually dispatch Release on `main` with `publish`
   selected. Both the original actor and rerun actor must be `brunonardini`.
   Pending changesets and initial `0.0.0` versions block preparation. This initial
   release path supports stable versions tagged `latest`; prereleases need a
   separately reviewed policy.
6. The preparation job has read-only repository permissions and no OIDC. It runs
   validation, asks Changesets for eligible versions, and packs dependency-ordered
   tarballs. It uploads the packed plan, integrity values, and commit/run identity.
   Packing runs in parallel, so preparation builds the workspace once in
   dependency order first; engine packages' `prepack` only checks that `dist/`
   exists and never rebuilds, which would race with dependent packages.
   No eligible packages means the staging job is skipped. Planning queries npm and
   is not cached; release jobs do not restore dependency or build caches.
7. Approve the protected environment only after checking the preparation result.
   A fresh staging runner downloads that exact artifact ID from the same workflow
   run. It verifies the repository, commit, run ID, package allowlist, paths, hashes,
   and packed metadata before sending any package. This runner installs no project
   dependencies, runs no build/tests, and passes `--ignore-scripts` to npm.
   Release runners require Node/npm and the system `tar` executable to inspect
   packed metadata; GitHub-hosted Ubuntu runners provide this tooling.
   Its only publishing command is `npm stage publish` on prebuilt tarballs.
8. Review the staged packages as `megatroom` in npm and approve them with 2FA.
   When core and CLI are released together, approve the compatible core first.
   OIDC cannot approve stages. Staging does not create GitHub releases or push Git
   tags, which would incorrectly imply public availability before npm approval.
   A partial staging failure does not roll back earlier submissions; inspect npm's
   staged versions and resolve them before rerunning. A new dispatch rebuilds the
   plan; rerunning a staging job reuses its prepared artifact until it expires.

The variable is an enablement switch, not an authorization boundary. The actor
checks, environment policies, protected source, npm permissions, and final human
approval work together. A repository administrator can change source/policies,
so do not grant administrative access to anyone who should not control releases.
Configure new trusted publishers close to the intended first OIDC submission;
npm currently expires unvalidated configurations after two days. No real staging,
approval, or publication is part of local tests.

The version job receives repository/PR write permissions. Only the gated staging
job receives OIDC permission; fork PR validation has no publishing credentials.
All Actions use full commit SHAs, and checkout does not persist Git credentials.
GitHub environment/npm account settings must be configured separately; YAML does
not create protected reviewers or npm trust automatically.

PRs generated with `GITHUB_TOKEN` may not automatically trigger CI. Before merging
the version PR, run CI manually against its head branch (the workflow must already
be present on the default branch):

```bash
gh workflow run ci.yml --ref <release-pr-branch>
```

Wait for the `validate` check on that exact commit before merging. Manual CI has the
same read-only validation job and no npm access. See `.changeset/README.md` for
contributor release guidance. `pnpm release:prepare` is a CI-context preparation
command; `pnpm release` is guarded and submits the prepared artifact to staging.

## Consumer interface and roadmap

Commands accept a canonical domain ID or alias (`typescript`, `ts`) and
`--category <category>`. `doctor`, `validate`, `requirements` and
`report validate` are implemented; the others are planned:

| Command | Responsibility |
| --- | --- |
| `nes doctor <domain>` | Informational, read-only diagnosis; exits 0 when it completes, even with violations. |
| `nes validate <domain>` | Same aggregation in enforcement mode for mandatory requirements; exits 2 when non-compliant, 3 when undetermined. |
| `nes install <domain>` | Apply the configuration and tooling a standard requires. |
| `nes fix <domain>` | Apply automatic remediations identified by `fixId`. |
| `nes apply <plan.json>` | Apply a reviewed Change Plan exactly as approved. |
| `nes requirements` | List requirements and show their content and semantic guidance. |
| `nes report` | Validate a derived report against its original (implemented) and render reports (planned). |
| `nes skills install <domain>` | Install the domain's agent skill in the user or project scope. |
| `nes version` | Eventually report engine and resolved Registry versions. |

**No traces in assessed projects.** NES is stateless by default: the selected
standard is the desired state, and every run recomputes the difference. NES
creates no configuration or lock file in a project; pinning versions requires a
configuration the user passes explicitly or keeps in the user configuration
directory. `doctor` and `validate` never write to the project, and reports are
written only to an explicit `--output` path. Registry content and caches live in
the operating system cache directory. NES sends no telemetry and uses the network
only to resolve Registry content, with an offline mode. `install` and `fix` add
no NES banners, comments, fields, dependencies or hooks; they follow the
project's conventions and produce minimal, idempotent diffs, indistinguishable
from the same change made by a person or another tool. They show the planned
diff and ask for confirmation; `--yes` applies unattended, `--dry-run` writes
nothing (and emits a versioned Change Plan with `--format json`), and a dirty
working tree or a project without Git is refused without `--force`. Declining
the confirmation exits 4. `install` edits dependency manifests and prints the
package-manager command to run; NES never runs the package manager or other
project code. Registry content comes from the `@nardini/nes-registry` npm
tarball, downloaded over HTTPS without executing npm and verified before use.

**CLI and agent skills.** The CLI performs every deterministic check without API
keys, LLMs or token cost. Agent skills (for example `nes-doctor-typescript`)
read the CLI's JSON report, investigate only semantic requirements and heuristic
candidates, and produce a derived report that the CLI validates. Skill
installation supports Claude Code and OpenAI Codex first. The Assessment
Protocol rejects derived reports that add non-semantic assessments, so skills
complement the CLI instead of reimplementing it.

Next work includes canonical standards with stable IDs (starting with
TypeScript/TSDoc), corresponding rules and skills, executable consumer gates, a
Registry resolution and change-plan contract, and incremental implementation of
these commands. Agent adapters, dedicated configuration packages, and a
documentation portal require concrete needs first.

## Contributing

Read [AGENTS.md](AGENTS.md), preserve unrelated changes, keep source and documentation
in English, and implement focused contributions with appropriate tests. Explain
non-obvious contracts in TSDoc without declaration coverage targets. Run
each check listed under Development, inspect the diff, and include changesets for
affected distributions. GitHub Actions runs each check in a separate named step.
Document skipped checks and human review requirements honestly. The complete
TypeScript Documentation Standard will be a separate distributable contribution.

## License

[MIT](LICENSE), copyright 2026 Bruno Nardini.
