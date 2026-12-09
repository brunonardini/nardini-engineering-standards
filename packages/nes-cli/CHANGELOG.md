# @nardini/nes-cli

## 0.2.0

### Minor Changes

- 782a4b6: Invalid invocations now exit 64 (`EX_USAGE`) instead of 1, keeping usage errors
  distinct from operational failure (1), non-compliance (2) and undetermined
  compliance (3). The CLI now supports Node.js 24 or later, and published builds
  start from a clean `dist/` without source maps.

### Patch Changes

- 782a4b6: Use Commander for argument parsing, generated help, and usage errors, and picocolors
  for terminal-aware output styling. Preserve help and engine version reporting;
  unsupported invocations continue to fail with exit code 1 and now use Commander's
  diagnostics. Redirected output and NO_COLOR output remain free of ANSI styling.
- 671c690: Help output lists the planned consumer commands (doctor, validate, install, fix,
  requirements, report and skills) instead of the superseded init, sync, update and
  list. Every consumer command still fails with a usage error until implemented.
- Updated dependencies [782a4b6]
  - @nardini/nes-core@0.2.0

## 0.1.0

### Minor Changes

- 6bf7bee: Establish the unreleased engine foundation and deterministic Registry packaging.

### Patch Changes

- Updated dependencies [6bf7bee]
  - @nardini/nes-core@0.1.0
