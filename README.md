# Nardini Engineering Standards (NES)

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
- A minimal engine and CLI supporting help and engine version reporting.
- Deterministic Registry packaging of the four canonical pillar directories,
  a SHA-256 manifest, and read-only distribution verification.
- CI validation and release PR automation, with publication disabled by default.

Consumer installation, synchronization, upgrades, validation, adapters, profiles,
and a substantive standards catalog are planned. The pillar READMEs describe their
responsibilities; they do not constitute an implemented compliance catalog.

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

The **NES Engine** contains `packages/nes-cli` and `packages/nes-core`. The CLI owns
argument handling and presentation, delegating domain behavior to the core. The
core currently exposes engine version metadata. Future discovery, dependency and
profile resolution, integrity verification, compatibility, installation,
synchronization, validation, adapters, and configuration belong in the core.
The core must remain independent of CLI concerns.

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

## Technology and repository layout

| Concern | Choice |
| --- | --- |
| Runtime and package manager | Node.js 26.14.0 LTS, pnpm 12.26.0 (pinned) |
| Language and modules | TypeScript 5.9.3, strict mode, ESM/NodeNext |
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
├── standards/                  # Canonical Engineering Standards
├── rules/                      # Canonical Agent Rules
├── skills/                     # Canonical Agent Skills
├── quality-gates/              # Canonical consumer gate content
├── packages/
│   ├── nes-cli/                # Argument handling and output; nes executable
│   ├── nes-core/               # Programmatic engine foundation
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

Install Node.js **26.14.0** using a version manager supporting `.node-version` or
`.nvmrc`, and install **pnpm 12.26.0** using the
[official pnpm installation instructions](https://pnpm.io/installation).
From the repository root:

```bash
pnpm install --frozen-lockfile
pnpm validate
```

| Command | Behavior |
| --- | --- |
| `pnpm build` | Build engine packages in dependency order and generate the Registry. |
| `pnpm lint` | Lint source, tests, and scripts; reject invalid TSDoc syntax. |
| `pnpm typecheck` | Strictly check TypeScript source and tests. |
| `pnpm test` | Build prerequisites and run Vitest tests. |
| `pnpm validate` | Run lint, types, tests, builds, Registry integrity, and repository boundary checks. |
| `pnpm changeset` | Record affected packages and release intent interactively. |
| `pnpm version-packages` | Apply pending version changes and package changelogs; modifies files. |

After building, exercise the local CLI with:

```bash
node packages/nes-cli/dist/index.js --help
node packages/nes-cli/dist/index.js version
```

Only help and engine version reporting work today. Unsupported commands exit 1.
No public installation command is provided because the packages are unreleased.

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

Publication requires all of the following, which have **not** been configured or
verified in this bootstrap:

1. Confirm npm package naming, scope ownership, initial package creation requirements,
   compatibility expectations, and the package-specific trusted publisher setup.
2. Configure [npm trusted publishing](https://docs.npmjs.com/trusted-publishers/)
   for this repository's `release.yml` workflow and `npm` environment. Confirm the
   pinned package-manager publishing path supports OIDC; avoid long-lived tokens.
3. Protect the GitHub `npm` environment with required human review. Set the repository
   variable `NES_PUBLISH_ENABLED=true` only after these prerequisites are reviewed.
4. Merge the release PR, then explicitly dispatch Release on `main` with `publish`
   selected. The guarded job validates the checkout before Changesets publishes
   only versions absent from npm, with provenance linking artifacts to the commit.

The version job has only repository/PR write permissions. Only the gated publication
job receives OIDC permission; fork PR validation has no publishing credentials.
No package was published as part of setup. Never run a publish operation merely to
test the foundation. See `.changeset/README.md` for contributor release guidance.

## Planned consumer interface and roadmap

These commands describe future contracts, except the minimal version output above:

| Command | Intended responsibility |
| --- | --- |
| `nes init` | Initialize project configuration. |
| `nes install` | Install selected standards, profiles, and artifacts. |
| `nes sync` | Reconcile the project with its locked desired state. |
| `nes validate` | Verify artifact integrity and applicable requirements. |
| `nes update` | Resolve and apply newer compatible artifact versions. |
| `nes list` | Discover available or installed artifacts. |
| `nes version` | Eventually report engine and resolved Registry versions. |

Future `nes.json` will declare desired state; `nes.lock.json` will record resolved
versions and integrity. Their schemas are undecided. They must support reproducible
installation, explicit resolution, compatibility checks, integrity, deterministic
idempotent synchronization, and auditable upgrades. Installation, synchronization,
and version upgrades remain separate operations. Preview changes, track managed
artifacts separately from project content, preserve local edits, and surface
conflicts before writes. Consumer validation must remain read-only and offer both
human-readable and machine-readable results with CI-compatible statuses.

Next work includes canonical standards with stable IDs, corresponding rules and
skills, executable consumer gates, a Registry resolution/compatibility contract,
and incremental implementation of consumer commands. Agent adapters, dedicated
configuration packages, and a documentation portal require concrete needs first.

## Contributing

Read [AGENTS.md](AGENTS.md), preserve unrelated changes, keep source and documentation
in English, and implement focused contributions with appropriate tests. Explain
non-obvious contracts in TSDoc without declaration coverage targets. Run
`pnpm validate`, inspect the diff, and include changesets for affected distributions.
Document skipped checks and human review requirements honestly. The complete
TypeScript Documentation Standard will be a separate distributable contribution.

## License

[MIT](LICENSE), copyright 2026 Bruno Nardini.
