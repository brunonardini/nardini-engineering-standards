# @nardini/nes-registry

## 0.3.0

### Minor Changes

- dad3486: Replace the top-level `nes validate <domain>` command with `nes doctor <domain> --check`.
  Add interactive TypeScript adoption planning, explicit unattended selections, scoped
  agent artifacts and a validated Adoption Plan contract. Plans propose changes only;
  application and individual artifact installation remain separate future commands.

## 0.2.1

### Patch Changes

- 49f905c: Add a package README with installation, usage and guarantees, shown on the npm package page.

## 0.2.0

### Minor Changes

- 8a510c0: Add the TypeScript Engineering Standard 1.0.0 (`typescript`, alias `ts`): a
  catalog of 17 requirements across documentation, compiler, modules and linting,
  the normative standard document, TypeScript agent rules, the
  `nes-doctor-typescript` skill for semantic review, and quality-gate definitions.

### Patch Changes

- 61b831a: The TypeScript quality-gate definitions name the `@nardini/nes-gates` package,
  where the TypeScript checks now live.

## 0.1.0

### Minor Changes

- 6bf7bee: Establish the unreleased engine foundation and deterministic Registry packaging.
