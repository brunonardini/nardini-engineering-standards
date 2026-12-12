# @nardini/nes-core

## 0.4.0

### Minor Changes

- dad3486: Replace the top-level `nes validate <domain>` command with `nes doctor <domain> --check`.
  Add interactive TypeScript adoption planning, explicit unattended selections, scoped
  agent artifacts and a validated Adoption Plan contract. Plans propose changes only;
  application and individual artifact installation remain separate future commands.

## 0.3.1

### Patch Changes

- 49f905c: Add a package README with installation, usage and guarantees, shown on the npm package page.

## 0.3.0

### Minor Changes

- 0e75d1b: Add the Change Plan 1.0.0 contract: a bundled schema, generated `ChangePlan`
  types, `validateChangePlan` (operation, hash, size, path-collision and
  traceability rules, plus requirement, source-report, precondition and
  line-ending checks against supplied context), and `diffChangePlan`, which
  derives deterministic unified diffs for review. No plan is produced or applied
  by the engine yet.
- 8a510c0: Add the doctor engine: `scanProject` (read-only snapshots that honor `.gitignore`
  and never follow symbolic links), `loadRegistry` with SHA-256 verification,
  `resolveDomain`, `findRequirements`, and `runDoctor`, which selects
  requirements, evaluates registered conditions and checks, records semantic work
  as pending, rejects invalid gate results, and returns a validated Diagnostic
  Report. The engine evaluator may now record condition-based `NOT_APPLICABLE`
  results. Adds `UsageError` and `RegistryError`.

## 0.2.0

### Minor Changes

- 782a4b6: Add version 1.0.0 assessment protocol contracts, bundled offline schemas, bounded
  YAML and JSON parsing (`parseContractYaml`, `parseContractJson`), structural and
  semantic validators, catalog validation (`validateCatalogs`), pure report
  aggregation, and derived-report integrity checks. Aggregation and report
  validation use indexed lookups and scale to tens of thousands of scopes. Schemas
  are compiled on first validation, so importing the engine performs no file
  access. `validateAssessment` requires the canonical requirement, `selectRequirements`
  reports unknown IDs as diagnostics, and contradiction acknowledgements use the
  structured `Limitation.requirementId`. Published builds start from a clean
  `dist/`, ship no source maps, and support Node.js 24 or later. Engine package and
  protocol versions remain independent. No consumer Doctor command or Registry
  dependency is added.

## 0.1.0

### Minor Changes

- 6bf7bee: Establish the unreleased engine foundation and deterministic Registry packaging.
