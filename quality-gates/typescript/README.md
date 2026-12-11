# TypeScript Quality Gates

Deterministic and heuristic checks for the
[TypeScript Engineering Standard](../../standards/typescript/README.md),
implemented by the `typescript` module of the `@nardini/nes-gates` package and run by
`nes doctor typescript` and `nes doctor typescript --check`.

## Execution model

- **Read-only.** Checks read project files as data. They never write, never
  import project modules, never execute project code or package scripts, and
  never use the project's `node_modules` tooling.
- **Pinned tools.** TypeScript 5.9.3 parses sources and resolves `tsconfig`
  inheritance; `@microsoft/tsdoc` 0.17.1 and `@microsoft/tsdoc-config` 0.18.3
  parse TSDoc and the project's `tsdoc.json`. Versions are fixed by the gate
  package release, so results are reproducible.
- **Scope.** One repository scope per run. Exclusions follow the standard and are
  recorded in coverage with an `EXCLUSION_REASON` limitation.

## Checks

| Check | Requirement | Inputs | Result |
| --- | --- | --- | --- |
| `typescript.documentation.syntax` | TS-DOC-001 | Source files, `tsdoc.json` | Violation per TSDoc parser message, with location, except empty `@deprecated` messages (TS-DOC-003). |
| `typescript.documentation.parameters` | TS-DOC-002 | Source files | Violation per `@param`/`@typeParam` naming no parameter. |
| `typescript.documentation.deprecation` | TS-DOC-003 | Source files | Violation per empty `@deprecated`. |
| `typescript.documentation.redundancy` | TS-DOC-004 | Source files | Candidates: summaries made only of name and filler words. |
| `typescript.documentation.contracts` | TS-DOC-005 | Source files | Candidates: exported functions that throw without `@throws`. |
| `typescript.compiler.strict` | TS-CMP-001 | `tsconfig.json` files | Violation per configuration without `strict`, or when none exists. |
| `typescript.compiler.unchecked-indexed-access` | TS-CMP-002 | `tsconfig.json` files | Violation per configuration without the option. |
| `typescript.compiler.exact-optional-property-types` | TS-CMP-003 | `tsconfig.json` files | Violation per configuration without the option. |
| `typescript.compiler.safety-flags` | TS-CMP-004 | `tsconfig.json` files | Violation per missing flag. |
| `typescript.modules.resolution` | TS-MOD-001 | `tsconfig.json` files, bundler configuration files | Violation per configuration whose resolution does not match its runtime. |
| `typescript.modules.verbatim-module-syntax` | TS-MOD-002 | `tsconfig.json` files | Violation per configuration without the option. |
| `typescript.modules.isolated-modules` | TS-MOD-003 | `tsconfig.json` files | Violation per configuration without `isolatedModules` or `verbatimModuleSyntax`. |
| `typescript.linting.typescript-eslint` | TS-LNT-001 | Root `eslint.config.*`, `package.json` | Violation when missing; review required when the configuration cannot be read statically. |
| `typescript.linting.tsdoc-rule` | TS-LNT-002 | Root `eslint.config.*` | Violation when `tsdoc/syntax` is not set to `error`. |
| `typescript.linting.max-warnings` | TS-LNT-003 | `package.json` | Violation when the `lint` script allows warnings. |
| `typescript.linting.lint-script` | TS-LNT-004 | `package.json` | Violation when no `lint` script exists. |

Deterministic checks report `PASS` or `FAIL`; heuristic checks report
`REVIEW_REQUIRED` with candidates, never violations. A check that cannot
complete reports `ERROR` with a limitation. TS-DOC-006 has no check: it is
reviewed semantically.

## Exit codes

`nes doctor typescript` exits 0 when the diagnosis completes and 1 on
operational failure. `nes doctor typescript --check` exits 0 when compliant or not
applicable, 2 when a MUST requirement fails, 3 when mandatory compliance is
undetermined, and 1 on operational failure. Invalid invocations exit 64.

## Remediation

Each finding carries the requirement's recommendation. `nes plan typescript`
uses the same diagnosis to propose supported configuration changes and artifact
installations. It does not rewrite source documentation. Changes are not applied
by the gates; plan application remains a separate operation.
