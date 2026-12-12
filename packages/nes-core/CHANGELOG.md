# @nardini/nes-core

## 0.5.0

### Minor Changes

- 2ae1d70: Discover adoption choices from validated read-only proposals so the CLI offers only actions that change project or scoped artifact files. Omit satisfied, unsupported and conflicting operations; report assessed automatic compliance separately from outstanding reviews. Exit without writing a plan when no actions remain, and save empty selections only with explicit output.
- 2ae1d70: Provide detached structured application previews while preserving existing text callbacks. Show compact scoped file lists with operation markers and unique review notes in apply and install, expose complete diffs through --diff, and report completed operation counts followed by manual instructions after success.
- 2ae1d70: Ask for a temporary plan directory with .nes/ suggested, default unattended plans to that directory, and support --directory or an exact --output. Check the project .gitignore when .nes/ is used and offer a separately approved /.nes/ rule, with --add-to-gitignore for unattended approval. Save documents and new directories with private permissions, reject unsafe destinations, restore prior ignore content on failure, and leave Git staging and application checks unchanged.
- 2ae1d70: Apply reviewed TypeScript Adoption Plans with validated destinations, hash preconditions, exact previews, explicit approval, dry runs and rollback on write failure. Install individual TypeScript skills, rules and development libraries through the same planning and application flow. Suggest the saved plan's apply command after generation and document the supported behavior and limitations.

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
