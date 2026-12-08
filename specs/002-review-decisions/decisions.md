# Review Decisions — Foundation and Assessment Protocol v1

- **Work item:** 002 — Review decisions
- **Date:** 2026-12-08
- **Decided by:** repository owner
- **Status:** Accepted
- **Scope:** Review of the existing foundation and the uncommitted Assessment
  Protocol v1 implementation on `feat/add-typescript-definition`.

This is a development work item. It is versioned together with its
implementation and deleted when the work is complete. Nothing in the project may
reference it; durable outcomes belong in `specifications/`, `README.md`,
`AGENTS.md`, or code.

## Review evidence

All Definition of Done checks exited 0 (`install --frozen-lockfile`,
`validate:contracts`, `lint`, `typecheck`, `test`, `test:scripts`, `build`,
`validate:registry`, `validate:repository`; 133 tests). They ran on Node.js
24.21.0 instead of the pinned 26.14.0 because pnpm only warned about the engine
mismatch.

Measured with one requirement and N file scopes:

| Scopes | `aggregateReport` | `validateReport` |
| --- | --- | --- |
| 1,000 | 337 ms | 982 ms |
| 4,000 | 5.4 s | 14.8 s |

Confirmed by probe: a `CONTRADICTORY_RESULTS` limitation mentioning
`TS-DOC-0010` satisfies the contradiction check for `TS-DOC-001`.

## Part A — Code and repository decisions (this branch)

| ID | Finding | Decision |
| --- | --- | --- |
| H1 | Nested `filter` loops in `aggregation.ts` and `validation.ts` make aggregation and report validation quadratic or worse. | Pre-index once with `Map`s keyed by entry key, requirement, strategy and candidate. Behavior is unchanged. Add a performance test with a time budget. |
| H3 | Core and CLI builds do not clean `dist/`, so removed modules can be packed. Published `.js.map` files point to unpublished `src/`. | Clean `dist/` before compiling. Disable source maps in published build output. |
| M1 | Contradiction acknowledgement matches the requirement ID as a substring of a free-text `message`. | Add an optional structured `requirementId` field to `Limitation` in schema v1. `CONTRADICTORY_RESULTS` must use it. No release exists yet, so no consumer breaks. |
| M2 | `validateAssessment(result)` without a requirement is always invalid, unlike other validators that report missing context as warnings. | Make the `requirement` parameter mandatory in the type signature. |
| M3 | Schemas are read and compiled by Ajv at import time. Even `nes --version` pays for this. The source/build path switch couples runtime to source layout. | Compile schemas lazily on first validation. |
| M4 | `allErrors: true` runs on untrusted input, and JSON inputs have no size bound (only YAML is limited to 1 MiB). | Add a byte/size bound for JSON inputs. Keep `allErrors` for complete diagnostics, because input is now bounded. |
| M5 | Two `validateRegistry` functions with different meanings (core catalogs vs. Registry distribution integrity). | Rename the core function to `validateCatalogs`. |
| M6 | The Node.js pin is not enforced. Published packages require `>=26.14.0 <27`, which is too narrow for consumers. | Development always uses the pinned Node.js through nvm (`.nvmrc`), enforced with `engineStrict`. Published packages accept Node.js `>=24`. |
| M7 | `specifications/README.md` copies sections "4" and "8" from the work item. The normative documents contain work-item language ("in this work item", "by this task", "Do not implement registry fetching"). | Make `specifications/` self-contained and permanent: original section structure, no inherited numbering, no work-item language. Implementation status lives only in the root `README.md`. Add a test that fails if `specifications/` mentions `specs/`, "work item" or "this task". |
| M7b | Role of `specs/`. | `specs/` holds disposable work items. They are versioned with their implementation for review and deleted on completion; Git history keeps them. Nothing in the project references them. Update `README.md` and `AGENTS.md` accordingly. |
| L1 | An unsupported `schemaVersion` yields both `UNSUPPORTED_VERSION` and `SCHEMA_CONST`. | Emit only `UNSUPPORTED_VERSION`. |
| L2 | `selectRequirements` throws on unknown IDs. | Return a `Validation` with an `UNKNOWN_REQUIREMENT` diagnostic. |
| L3 | A missing Registry distribution file surfaces as a raw `ENOENT`. | Report a named error identifying the missing file. |
| L4 | CLI usage errors exit 1, the same code as operational failure. | Exit 64 (`EX_USAGE`) for invalid invocations. Exit codes become 0 success, 1 operational failure, 2 non-compliance, 3 undetermined, 64 usage error. |

### Part A implementation record

Applied on 2026-12-08; nothing committed yet.

- **H1:** `indexReport` builds the lookup tables once and is shared by aggregation
  and report validation. Validation for 4,000 scopes dropped from 14.8 s to 36 ms;
  20,000 scopes validate in about 134 ms. The new test validates 20,000 scopes
  within a 10 s budget.
- **H3:** `scripts/clean-dist.mjs` runs before every core and CLI build.
  `sourceMap` is disabled in both `tsconfig.build.json` files. A planted stale
  module was removed by the next build, and no `.map` files remain.
- **M1:** `Limitation.requirementId` was added to `common.schema.json` and the
  types were regenerated. A test shows a `TS-DOC-0010` reference no longer
  acknowledges `TS-DOC-001`.
- **M2:** An undefined strategy is now reported as `UNKNOWN_STRATEGY`.
- **M3/M4:** `parseContractJson` (64 MiB default, configurable through
  `maxBytes`) was added, along with the `MAX_YAML_BYTES` and
  `DEFAULT_MAX_JSON_BYTES` exports. A test imports a built copy without schemas
  and shows that `engineVersion` still works.
- **M6:** `engineStrict: true` rejected installation on Node.js 24.21.0. The CI
  `validate` job now switches to Node.js 24 after the build and runs
  `scripts/smoke-packages.mjs` (also `pnpm test:runtime`). It passed locally on
  24.21.0.
- **M7:** `specifications/README.md` was rewritten without the inherited sections.
  The CLI exit-code section is now normative and includes 64. `validate-repository`
  rejects work-item language in `specifications/` and any `specs/NNN-` link
  outside `specs/`. Both rejections were confirmed with planted violations.
- **Release notes:** the unreleased `@nardini/nes-core` minor changeset was
  extended. A new `@nardini/nes-cli` minor changeset covers the exit-code change,
  because pre-1.0 minors signal behavior changes. No Registry changeset is
  needed, because only the build script changed, not distributed content.
- **Checks:** all passed on Node.js 26.14.0 (frozen install, `validate:contracts`,
  `lint`, `typecheck`, `test` with 138 tests, `test:scripts`, `build`,
  `validate:registry`, `validate:repository`, `test:runtime`).

## Part B — Consumer design decisions (next work item)

### B1. No traces in assessed projects

NES must be usable as an auditor and configurator on any project, including
third-party company projects, without leaving evidence that NES was used.

- **Stateless by default.** The selected standard is the desired state.
  `doctor` and `validate` recompute the difference on every run. No lock or
  configuration file is created in the project.
- **Opt-in configuration only.** Pinning versions or selections requires an
  explicit configuration, passed with `--config <path>` or stored in the user's
  configuration directory. NES never creates it automatically. This replaces the
  planned project-level `nes.json` and `nes.lock.json` in the README roadmap.
- **Read-only audits.** `doctor` and `validate` never write to the project.
  Reports are written only to an explicit `--output` path.
- **Cache outside the project.** Registry content and caches live in the
  operating system cache directory (XDG on Linux), never in the repository.
- **No NES marks.** `install` and `fix` add no banners, generated-by comments,
  `nes` fields, `@nardini/*` dependencies or hooks. They follow the project's
  conventions (indentation, line endings, key order) and produce minimal,
  idempotent diffs. The result is indistinguishable from a person or AI making
  the same change.
- **Zero telemetry.** Network access is used only to resolve the Registry. An
  offline mode works with cached or local Registry content.

### B2. Safe modification (`install`, `fix`)

- Show the planned diff and ask for confirmation in an interactive terminal.
- `--yes` applies without prompting (CI and agents). `--dry-run` only shows the
  diff.
- Refuse to run on a dirty working tree unless `--force` is given.
- A remediation/change-plan contract must be specified before implementation.

### B3. Command taxonomy

| Command | Responsibility | Exit behavior |
| --- | --- | --- |
| `nes doctor <domain>` | Informational, read-only diagnosis. | 0 for a completed diagnosis; 1 operational failure. |
| `nes validate <domain>` | Same aggregation in enforcement mode for mandatory (MUST) requirements. | 0 compliant/not applicable; 2 non-compliant; 3 undetermined; 1 operational failure. |
| `nes install <domain>` | Apply configuration and tooling required by a standard. | Per B2. |
| `nes fix <domain>` | Apply automatic remediations identified by `fixId`. | Per B2. |

All commands accept the canonical domain ID or a catalog alias (`typescript`,
`ts`) and `--category <category>`, which maps to the requirement `category`.
Usage errors exit 64.

### B4. CLI and AI skill separation

The CLI works without API keys, LLMs or token cost. Skills complement the CLI and
never reimplement deterministic checks. The validator's `DERIVED_STRATEGY` rule
already rejects derived reports that add non-semantic assessments.

The CLI exposes:

1. A canonical JSON report (`doctor --format json`, to stdout or `--output`) as
   the skill's input.
2. Requirement and semantic guidance lookup (for example,
   `nes requirements show TS-DOC-002 --format json`), because reports omit
   descriptions by design.
3. Validation of a skill-produced derived report against its original
   (provenance, `DERIVED_STRATEGY`, recomputed compliance).
4. Rendering of a derived report in text/Markdown with the same presentation as
   `doctor`.

Skill workflow: run the CLI → read the report → investigate only `semantic`
strategies left `NOT_EVALUATED` and heuristic candidates → emit a derived report
(`derivedFrom`) → validate it with the CLI.

### B5. Skill naming and installation scope

- Skills use the canonical domain ID: `nes-doctor-typescript`. Aliases such as
  `ts` exist only in the CLI; the skill description mentions them for
  activation.
- Installing skills asks the user for the scope and recommends the user scope
  (the agent host's user skills directory). Project scope is available on
  request.
- Without an interactive terminal, the user scope is assumed and reported in the
  output.

## Execution order

1. Apply Part A on this branch, with tests and changesets.
2. Write the next work item covering Part B and update the `README.md` roadmap
   and `AGENTS.md`.
3. Implement the TypeScript/TSDoc standard and `nes doctor typescript`.
