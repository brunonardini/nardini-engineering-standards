# @nardini/nes-core

The programmatic engine of [Nardini Engineering Standards](https://github.com/brunonardini/nardini-engineering-standards)
(NES): the Assessment Protocol v1 contracts, their validators, and the doctor
engine used by the [`nes` CLI](https://www.npmjs.com/package/@nardini/nes-cli).
It does not depend on any CLI library.

```bash
npm install @nardini/nes-core
```

Node.js 24 or later is required. The package is ESM only.

## Assessment Protocol v1

The [normative specifications](https://github.com/brunonardini/nardini-engineering-standards/blob/main/specifications/README.md)
define five contracts. Their Draft 2020-12 JSON Schemas ship with this package and
generate its TypeScript types:

| Contract | Type | Purpose |
| --- | --- | --- |
| Engineering Requirement | `EngineeringRequirement`, `EngineeringCatalog` | Canonical obligations, applicability and deterministic, heuristic or semantic strategies. |
| Assessment Result | `AssessmentResult` | One strategy and scope, with evidence, findings, evaluator provenance and coverage. |
| Diagnostic Report | `DiagnosticReport` | Selected requirements, assessment plan, versions, results, coverage and mandatory compliance. |
| Change Plan | `ChangePlan` | The final content of each file an operation intends to create, modify or delete, with traceability. |
| Adoption Plan | `AdoptionPlan` | Original diagnosis, explicit selections, project Change Plan and separately scoped skill or rule Change Plans. |

Schemas are bundled and compiled on first validation. Importing the package
reads no files, and no schema is ever fetched from the network.

## API

### Parsing and structure

- `parseContractYaml(text)`: parses core YAML with unique keys, at most
  `MAX_YAML_BYTES` (1 MiB), 20 alias expansions and depth 64.
- `parseContractJson(text, options?)`: parses report input, bounded by
  `DEFAULT_MAX_JSON_BYTES` (64 MiB) unless configured.
- `validateStructure(...)`: rejects malformed data and unsupported contract
  versions.

### Semantics

- `validateRequirement`, `validateAssessment` (requires the canonical
  requirement), `validateCatalogs` and `validateReport` check behavioral and
  cross-object invariants.
- `selectRequirements` reports unknown IDs as diagnostics.
- `aggregateReport` computes summary and strategy coverage with indexed lookups,
  so reports with tens of thousands of scopes stay fast. Scope discovery remains
  a producer declaration.
- `validateChangePlan` checks operations, hashes, size limits
  (`MAX_CHANGE_BYTES`, `MAX_PLAN_CONTENT_BYTES`), path collisions and
  traceability. With supplied context it also checks requirement references,
  source-report findings, preconditions and line-ending preservation.
- `diffChangePlan` derives the deterministic unified diff shown before a plan is
  applied.
- `validateAdoptionPlan` validates the embedded report, subordinate Change Plans,
  version agreement, artifact targets and collisions across shared scopes.

### Adoption planning

- `preparePlan(context)` runs the same `runDoctor` engine and returns the original
  report and only choices whose individual read-only proposals contain validated
  file changes. TypeScript is the first supported planning domain. Artifact
  discovery requires `home` in the context and uses `hostScope` (default `user`);
  without `home`, only project configuration and library actions are considered.
  Already satisfied requirements, present dependencies, identical artifacts,
  conflicts and unsupported edits produce no available choice.
- `createPlan(options, prepared?)` computes an Adoption Plan from explicit
  selections. It never writes, installs dependencies or executes project code.
  User artifact preconditions are read only from declared destinations below the
  supplied home directory; absolute machine paths are not recorded.
  Passing prepared choices enforces that available action set. Direct calls
  without preparation continue to support known idempotent operations, including
  repeat installation. Prepared choices must use the same project and targets.
- TypeScript planning supports compiler and module configuration, new ESLint
  configuration, simple lint scripts, missing development dependencies, and
  scoped Codex or Claude Code skills and rules. Existing unsupported configuration
  is preserved with limitations. Dependency versions come from verified Registry
  metadata, existing versions are preserved, and TSDoc source fixes require review.

`inspectPlanDocument(project, destination)` checks occupied paths, safe parent
directories and the effective project `.gitignore` rules for `.nes/`, without
writing. `writePlanDocument(plan, options)` validates and exclusively creates the
document, with private file and new-directory permissions. Explicit
`addToGitignore` approval can append `/.nes/`; existing ignore bytes and newline
style are preserved. Symbolic links, hard-linked ignore files, Git metadata and
collisions with proposed destinations are rejected. Failed writes restore the
ignore file and remove the new document and empty directories, reporting any
restoration failure. Plans are limited to 64 MiB of serialized JSON. Callers must
prevent concurrent edits. No project changes are applied or staged.

The TypeScript parser is a pinned runtime
dependency for bounded JSONC edits, not a loader for project code.

### Plan application and individual installation

- `readAdoptionPlan(path)` reads a bounded JSON plan as data.
- `applyPlan(input, options)` validates a TypeScript Adoption Plan against canonical
  requirements, checks Git state, contained project and home destinations, and all
  file preconditions. Its `approve(text, details)` callback receives the legacy
  text preview plus detached `ApplyPreview` data before any write. The data groups
  file operations and exact diffs by resolved scope and root, with limitations
  and manual instructions. Changing this presentation data cannot change the
  files the engine writes. Existing single-argument callbacks remain supported.
  Presenters can show a compact file list, expose diffs on request, and display
  instructions only after successful application. It returns
  `applied`, `previewed` or `declined`. `dryRun` previews only; `force` accepts
  dirty or non-Git projects without weakening validation or hashes.
- Application rechecks preconditions after approval, preserves modified file modes,
  and restores previous contents and removes new files and directories on write
  failure. Restoration failures identify the affected paths. Callers must prevent
  concurrent edits during application; this is not an operating system transaction.
- `createInstallPlan(context, options)` plans one TypeScript skill, rule or tooling
  library using the same planner, without writing a plan document. Libraries edit
  only `package.json`; dependency installation and lockfile updates remain manual.

Plan validation does not authenticate its producer. Review plan contents before
approval. Instructions are displayed as data and are never executed.

Diagnostics carry paths and codes. When the original report or canonical
requirements are not supplied, validators return explicit warnings instead of
claiming provenance or snapshot agreement.

### Doctor engine

- `scanProject(root)`: a read-only snapshot of a project that honors
  `.gitignore`.
- `loadRegistry(path)`: loads Registry content from a local directory and
  verifies every artifact against its SHA-256 manifest.
- `resolveDomain`, `listDomains`, `findRequirements`: look up domains by ID or
  alias, and requirements by ID.
- `runDoctor(options)`: selects requirements, evaluates applicability, runs the
  registered checks of a `GatePack` and produces a validated Diagnostic Report.
- `UsageError`, `RegistryError`: errors callers can map to their own exit codes.

`engineVersion` exposes this package's version. Contract, engine, Registry and
standard versions are independent; the engine never pins a Registry version.

## Trust model

Registry content and reports are untrusted data. Parsing is bounded, unsafe keys
and paths are rejected, and Registry content only names checks: executable checks
come from trusted code such as
[`@nardini/nes-gates`](https://www.npmjs.com/package/@nardini/nes-gates).

## License

[MIT](https://github.com/brunonardini/nardini-engineering-standards/blob/main/LICENSE)
