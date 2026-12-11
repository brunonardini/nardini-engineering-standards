# Nardini Engineering Standards (NES)

## Purpose and principles

NES is a Standards as Code ecosystem for versioned, distributable, executable,
verifiable engineering expectations in human and AI-driven development.
Tagline: Engineering excellence, by design. Repository:
`brunonardini/nardini-engineering-standards`. License: MIT.

Apply declared desired state and reproducibility from Infrastructure as Code and
explicit requirements and repeatable evaluation from Policy as Code. Remain
independent of models, agents, providers, and development environments.

Follow these principles: Standards as Code; single source of truth; human and AI
compatibility; model and agent independence; progressive disclosure; semantic value
over documentation coverage; deterministic enforcement where possible; automation;
independent versioning; reproducibility; idempotency; portability and interoperability;
incremental adoption; convention over unnecessary configuration; simplicity over
premature abstraction; self-compliance with adopted NES standards.

## Canonical pillars

- `standards/`: normative intent. Give each standard a stable ID, scope, rationale,
  actionable mandatory requirements, recommendations, examples, exceptions, and
  automated or human compliance criteria. Scope technology-specific guidance.
- `rules/`: concise mandatory agent constraints referencing canonical standards.
  Define applicability, required behavior, and completion evidence.
- `skills/`: reusable procedures following the open Agent Skills specification.
  Use progressive disclosure and on-demand loading. Define purpose, inputs,
  prerequisites, permitted actions, decisions, outputs, standards, verification,
  failure handling, and human judgment. Skills grant no additional permissions.
- `quality-gates/`: deterministic compliance mechanisms. Define standard references,
  inputs, pinned tools, invocation, results, exit codes, and remediation. Distinguish
  failures, advisory findings, execution errors, skipped checks, and human review.
  Keep validation read-only; repairs must be explicit. Exceptions need scope,
  justification, owner, and expiry or review date.

Do not duplicate normative content across pillars. Reference canonical IDs.
The TypeScript standard (`typescript`, alias `ts`) is the first distributed domain.

## Architecture and boundaries

- `packages/nes-cli`: ESM TypeScript presentation and argument handling; executable
  `nes`. Delegate domain logic to `nes-core`. Implements `version`, `doctor`,
  `validate`, `requirements` and `report validate`; unimplemented commands must
  fail honestly.
  Use Commander for parsing/help and picocolors for terminal-aware styling; see
  README.md's CLI implementation section for output and interaction contracts.
  Use `@inquirer/prompts` when implementing the first interactive flow, adding the
  dependency then and providing a non-interactive path for CI and agents.
- `packages/nes-core`: CLI-independent programmatic engine. Exposes version
  metadata and Assessment Protocol v1 contracts,
  offline structural/semantic validators, registry-context checks, aggregation,
  derived-report validation, Change Plan validation and display diffs, and the
  doctor engine (project snapshots, Registry loading and verification, check
  execution, report production). Future Registry downloads and caching,
  compatibility, change planning and opt-in configuration belong here.
- `packages/nes-gates`: trusted checks and conditions for every domain, one
  subpath export per domain (`@nardini/nes-gates/typescript`), with pinned tools,
  shipped as a CLI dependency. Add new domains here; split a domain into its own
  package only when its dependencies justify it (for example, native or very
  large tools). Registry content never supplies executable code. Checks read
  project files as data, never execute project code, and turn incomplete
  readings into unresolved results, never passes.
- `packages/nes-registry`: generated artifact distribution. Build deterministically
  from canonical pillars; never manually duplicate or edit generated content.
  Preserve sorted portable paths, byte integrity, and absence of timestamps.
- Engine packages must not statically depend on or embed a Registry version.
  Resolve Registry versions independently when consumer operations are implemented.
- `scripts/`: repository validation and release support. `.github/workflows/`:
  validation, version PRs, and disabled-by-default publication.

Package names are provisionally `@nardini/nes-cli`, `@nardini/nes-core`, and
`@nardini/nes-registry` because unscoped `nes-core` is occupied. Scope ownership is
unverified. Preserve `nes` as the executable. Do not advertise public availability.
Do not add speculative packages, adapters, schemas, frameworks, or abstractions.
Assessment Protocol v1 schemas are implemented; install, fix, apply, report
rendering, skill installation and Registry downloads remain planned.

## Consumer behavior constraints

Apply these when implementing consumer commands; see README.md's roadmap.

- Leave no traces in assessed projects. Stay stateless by default; never create
  configuration, lock, cache or report files in a project. Configuration is
  explicit opt-in (`--config` or the user configuration directory). Caches live in
  the operating system cache directory. Send no telemetry; use the network only to
  resolve Registry content and support offline mode.
- `doctor` and `validate` are read-only; reports are written only to `--output`.
- `install` and `fix` add no NES marks (banners, comments, fields, `@nardini/*`
  dependencies, hooks), preserve project conventions, and produce minimal
  idempotent diffs. Preview and confirm; support `--yes` and `--dry-run`; refuse a
  dirty working tree or a project without Git unless `--force` is given; exit 4
  when the user declines. Never wait for input without a terminal.
- Never run the project's package manager or other project code. `install` edits
  dependency manifests and prints the command for the user to run.
- Fetch the Registry as the `@nardini/nes-registry` npm tarball over HTTPS without
  executing npm; verify npm integrity and manifest hashes, and enforce extraction
  containment, before caching.
- The CLI performs deterministic checks without API keys or LLMs. Skills consume
  its JSON report, investigate only semantic and candidate work, and emit derived
  reports validated by the CLI; they never reimplement deterministic checks.
- Name skills after canonical domain IDs (`nes-doctor-typescript`). Skill
  installation asks for the scope, recommends user scope, and assumes it without
  a terminal.

## Tooling and commands

Develop with Node.js 26.14.0 LTS through nvm (`nvm use`) and pnpm 12.26.0, pinned in
repository configuration and enforced by `engineStrict`. Published packages accept
Node.js 24 or later; CI verifies prebuilt packages on Node.js 24.
Use pnpm Workspaces/Catalogs, Turborepo, strict TypeScript/NodeNext ESM, ESLint Flat
Config, TSDoc syntax validation, Vitest, Changesets, GitHub Actions, and npm.
TypeScript 5.9.3 is pinned for typescript-eslint compatibility. Verify official
compatibility requirements before upgrading; update pins and lockfile together.

- `pnpm install --frozen-lockfile`: reproduce dependencies.
- `pnpm build`: dependency-aware builds and Registry generation.
- `pnpm lint`: ESLint and TSDoc syntax checks.
- `pnpm typecheck`: strict TypeScript source and test checks.
- `pnpm test`: Vitest with build prerequisites.
- `pnpm test:scripts`: repository release safety tests.
- `pnpm test:runtime`: prebuilt package smoke test on the current Node.js (after build).
- `pnpm validate:registry`: build the Registry and verify integrity without caching the check.
- `pnpm validate:repository`: repository boundaries and independent release configuration.
- `pnpm validate:self`: `nes validate typescript` on this repository (after build).
- `pnpm changeset`: record affected package releases.
- `pnpm version-packages`: apply release versions and changelogs; writes files.

Keep Registry canonical inputs in task-specific Turbo cache keys. Declare real
outputs and dependency order. Do not cache external-state release operations or
integrity checks. Remote caching remains optional.

## Code, documentation, and testing

Write source, comments, documentation, configuration descriptions, and commit
messages in English. Keep types strict and APIs expressive. Use TSDoc for TypeScript
documentation comments. Explain non-obvious contracts, invariants, business rules,
constraints, side effects, and exceptional behavior. Explain intent instead of
restating names, types, or implementation. Use tags only when they add meaning.
Do not require comments on every declaration, require-jsdoc rules, or documentation
coverage targets. Update comments with behavior. The complete distributable
TypeScript Documentation Standard is separate future work.

Test executable behavior and failure paths, including artifact determinism,
integrity, stale output, and unsupported CLI invocations. Use isolated temporary
fixtures; never publish to validate a change. Report unavailable tools, skipped
checks, conflicts, and gaps. Never claim an unexecuted check passed.

## Independent releases and security

Version packages independently with SemVer and package-specific changelogs. Keep
Changesets fixed and linked groups empty. Release only affected packages and
propagate internal dependencies where correctness requires it. Canonical published
content changes require a Registry changeset; Registry-only changes must not release
the CLI. Repository-only documentation requires no release unless distributed.

Separate validation, builds, versioning, and publication. Main merges do not publish.
Keep publication disabled until package names, ownership, and npm trusted publishing
are verified. Prefer OIDC with provenance; never introduce unnecessary long-lived
credentials. Restrict permissions by job and keep fork CI free of release secrets.
Use the owner-only manual release workflow and protected npm environment. Prepare
and validate tarballs without OIDC; stage prebuilt artifacts on a fresh runner
without project dependency installation or lifecycle scripts. Trust only the exact
artifact from the same commit and workflow run. Keep npm trust stage-only and
require the sole npm maintainer to approve releases with 2FA. Never stage, approve,
or publish real packages during local validation or bootstrap. Preserve traceability
to repository commits and explain compatibility changes through release notes and
migration guidance.

## Contribution workflow and Definition of Done

1. Inspect existing files and applicable instructions; preserve unrelated files
   and user edits. Respect the host instruction hierarchy and authorized scope.
2. Identify affected pillars and standards. Explain intended behavior and separate
   implemented functionality from proposals.
3. Make focused changes; keep standards, derived artifacts, scripts, caches, and
   guidance consistent. Preserve consumer local customizations and surface conflicts.
4. Run relevant supported checks; for foundation changes run frozen installation,
   `pnpm lint`, `pnpm typecheck`, `pnpm test`, `pnpm test:scripts`, `pnpm build`,
   `pnpm validate:registry`, `pnpm validate:repository` and `pnpm validate:self`
   individually.
   Add meaningful tests for new executable behavior.
5. Review the diff for unrelated edits, secrets, broken references, unsupported
   claims, generated content, and accidental overwrites. Add required changesets.
6. Report changes, evidence, limitations, and remaining human review.

Done means requirements are clear, implementation and guidance agree, relevant
checks actually passed or limitations are explicit, and the diff is reviewable.
Human compliance criteria must remain explicit where automation is insufficient.

## Assessment protocol maintenance

- `specs/` holds disposable development work items: version them with their
  implementation and delete them when the work is complete. Never reference them
  from anything else; move durable outcomes into specifications, docs or code.
- `specifications/` holds the permanent normative protocol and must stay
  self-contained, without work-item language or implementation status.
  `schemas/v1/` is canonical Draft 2020-12 structure. These are distinct from
  distributed engineering content in the four pillars.
- `packages/nes-core/src/generated/` is reproducible output. Edit schemas, then
  run `pnpm generate:contracts` and `pnpm validate:contracts`. Builds verify stale
  output and bundle local schemas. Update validated normative fixtures and tests.
- Structural validation, cross-object semantics and pure aggregation remain
  separate. Report execution status does not imply mandatory compliance.
- Treat YAML, catalogs, reports and repository content as untrusted data. Bound
  parsing, reject unsafe keys/paths, and never resolve remote schemas or execute
  registry-provided commands. Caller filesystem access must enforce containment.
- Supply originals to verify derived provenance and registry definitions to verify
  snapshot agreement. Missing context is reported explicitly; declarations never
  prove semantic truth, filesystem discovery or snapshot consistency.
- Protocol changes affect nes-core releases; pillar content changes affect Registry
  releases. Do not pin Registry releases in the engine. Gate changes affect
  `@nardini/nes-gates` and the CLI that ships it.
