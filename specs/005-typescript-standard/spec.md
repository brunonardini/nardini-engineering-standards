# NES TypeScript Standard v1

- **Work item:** 005 — TypeScript standard
- **Status:** Implemented
- **Depends on:** Assessment Protocol 1.0.0 and Change Plan 1.0.0 (`specifications/`)
- **Language:** English

This is a disposable development work item. Version it with its implementation
and delete it when the work is complete. Durable outcomes belong in the four
pillars, `specifications/`, `README.md`, `AGENTS.md` or code.

## 1. Context

The TypeScript standard is the first real NES domain. It turns TypeScript and
TSDoc engineering expectations into requirements that the CLI checks
deterministically (`nes doctor ts`, `nes validate ts`) and that an agent skill
(`nes-doctor-typescript`) complements semantically. It also becomes the first
substantive content of the Registry and is applied to the NES repository itself.

## 2. Decisions

Each decision below was confirmed by the repository owner.

| ID | Topic | Decision |
| --- | --- | --- |
| T1 | Domain | Canonical ID `typescript`, alias `ts`. |
| T2 | Categories | `documentation`, `compiler`, `modules` and `linting`, selectable with `--category`. |
| T3 | Identifiers | `TS-<GROUP>-NNN`, with groups `DOC`, `CMP`, `MOD` and `LNT` matching the categories. |
| T4 | Layout | Content lives per domain in each pillar: `standards/typescript/` (normative README, `catalog.yaml`, `requirements/<category>/*.yaml`), `rules/typescript/`, `skills/nes-doctor-typescript/` and `quality-gates/typescript/`. |
| T5 | Documentation philosophy | Selective by semantic value, with no coverage target. Comments document non-obvious contracts; comments that only restate names, signatures or types are discouraged. |
| T6 | Documentation scope | Documentation requirements assess the project's `.ts`, `.tsx`, `.mts` and `.cts` source files. They exclude `.d.ts` files, `node_modules`, build outputs (`outDir`), files marked as generated (`@generated` or "Do not edit") and tests. Each exclusion is recorded in coverage with its reason. |
| T7 | TSDoc verification | The gate bundles the official TSDoc parser (`@microsoft/tsdoc`) and the TypeScript compiler at fixed versions. It never uses the project's `node_modules` or executes project code. |
| T8 | Gate package | `@nardini/nes-gates-typescript`, a pinned dependency of the CLI. Heavy dependencies stay out of `nes-core`; Registry content stays data only. |
| T9 | Install | `nes install ts` configures `tsconfig` options, ESLint with `typescript-eslint` and `eslint-plugin-tsdoc` (manifest and config), and `lint`/`typecheck` scripts. It adds only what is missing; existing differing configuration is never overwritten and becomes a plan limitation for human decision. |
| T10 | Self-compliance | The NES repository follows the standard. Once the gate exists, CI runs `nes validate ts` on the repository; until then compliance is reviewed manually. |
| T11 | Delivery | One pull request delivers the content, the gate package and `nes doctor`/`nes validate` for this domain. |

## 3. Requirements

| ID | Title | Category | Level | Strategies |
| --- | --- | --- | --- | --- |
| TS-DOC-001 | Valid TSDoc syntax | documentation | MUST | deterministic verification |
| TS-DOC-002 | Parameter tags match declarations (`@param`, `@typeParam`) | documentation | MUST | deterministic verification |
| TS-DOC-003 | Deprecations explain the alternative or reason | documentation | SHOULD | deterministic verification |
| TS-DOC-004 | No redundant documentation | documentation | SHOULD | heuristic candidate discovery + semantic verification |
| TS-DOC-005 | Non-obvious contracts are documented | documentation | SHOULD | heuristic candidate discovery + semantic verification |
| TS-DOC-006 | Comments explain intent, not implementation | documentation | SHOULD | semantic verification |
| TS-CMP-001 | `strict` is enabled | compiler | MUST | deterministic verification |
| TS-CMP-002 | `noUncheckedIndexedAccess` is enabled | compiler | SHOULD | deterministic verification |
| TS-CMP-003 | `exactOptionalPropertyTypes` is enabled | compiler | SHOULD | deterministic verification |
| TS-CMP-004 | Extra safety flags (`noImplicitOverride`, `noFallthroughCasesInSwitch`, `noImplicitReturns`) | compiler | SHOULD | deterministic verification |
| TS-MOD-001 | Module resolution matches the runtime (`NodeNext` for Node, `Bundler` for bundled apps) | modules | SHOULD | deterministic verification |
| TS-MOD-002 | `verbatimModuleSyntax` is enabled | modules | SHOULD | deterministic verification |
| TS-MOD-003 | `isolatedModules` is enabled | modules | SHOULD | deterministic verification |
| TS-LNT-001 | ESLint with `typescript-eslint` recommended rules | linting | SHOULD | deterministic verification |
| TS-LNT-002 | `tsdoc/syntax` rule enabled as an error | linting | SHOULD | deterministic verification |
| TS-LNT-003 | Lint fails on warnings | linting | SHOULD | deterministic verification |
| TS-LNT-004 | A `lint` script exists | linting | SHOULD | deterministic verification |

Compiler and module requirements read the effective `tsconfig` (following
`extends` within the project). Linting requirements read configuration and
manifests as data; ESLint configuration files that are code are analyzed
statically, never executed, and unresolvable cases are reported as unresolved,
not as violations.

## 4. Deliverables

1. **Standard content (Registry):**
   - `standards/typescript/README.md`: scope, rationale, requirements with
     examples and exceptions, compliance criteria.
   - `standards/typescript/catalog.yaml` and one YAML file per requirement,
     validated by `validateCatalogs` in tests.
   - `rules/typescript/`: concise agent rules referencing requirement IDs.
   - `skills/nes-doctor-typescript/SKILL.md`: the semantic review workflow of
     the consumer command design, for TS-DOC-004 to TS-DOC-006.
   - `quality-gates/typescript/`: gate definitions (inputs, pinned tools,
     results, exit codes, remediation) referencing requirement IDs.
2. **Gate package** `@nardini/nes-gates-typescript`: registered checks for every
   deterministic and heuristic strategy, producing Assessment Results.
3. **Engine and CLI:** project discovery, assessment planning, execution of
   registered checks, aggregation, and `nes doctor <domain>` /
   `nes validate <domain>` with `--category`, `--format text|json` and
   `--output`, following the exit-code contract.
4. **Self-compliance:** CI runs `nes validate ts` on this repository.
5. Changesets for the Registry, the new gate package, `nes-core` and `nes-cli`.

## 5. Scope boundaries

- **Registry source:** `doctor` and `validate` read Registry content from
  `--registry <path>` or from the Registry package built in this repository.
  Downloading the Registry from npm remains a separate consumer-command step.
- **Out of scope:** `install`, `fix`, `apply` and `skills install`, which depend
  on the Change Plan writer; production of Markdown reports beyond text and
  JSON.

## 6. Verification requirements

| Scenario | Expected |
| --- | --- |
| Catalog and requirement files | Pass `validateCatalogs` with standard paths supplied. |
| Fixture projects with violations of each deterministic requirement | `doctor` reports a FAIL with evidenced violations and locations. |
| Conforming fixture project | Deterministic requirements PASS; semantic ones are `NOT_EVALUATED`; `validate` exits 0 when all MUST requirements pass. |
| Heuristic candidates | Redundant comments and undocumented throwing exports appear as candidates, never as violations. |
| Exclusions | Tests, `.d.ts`, generated files and build outputs are excluded and counted with reasons. |
| `--category documentation` | Only documentation requirements are selected. |
| No traces | The fixture project tree is byte-identical after `doctor` and `validate`. |
| No project code execution | Checks never import or spawn anything from the project. |
| Self-compliance | `nes validate ts` passes on this repository. |
| Reports | Every JSON report passes `validateReport` with the canonical requirements. |

## 7. Implementation notes

- **Registry source:** `--registry <path>` is required. Defaulting to "the
  Registry built in this repository" would make the CLI depend on where it runs;
  `pnpm validate:self` passes `packages/nes-registry/dist` explicitly instead.
- **Additional commands:** `nes requirements list|show` and `nes report validate`
  were added so the `nes-doctor-typescript` skill can load guidance and validate
  derived reports. Report rendering remains planned.
- **Protocol adjustment:** the `engine` evaluator may record `NOT_APPLICABLE`
  results established from a registered condition (Assessment Result
  specification and validator updated).
- **Project files:** snapshots honor `.gitignore` files at every level and never
  run Git, whose repository configuration can execute commands.
- **Overlap resolved:** the TSDoc parser reports an empty `@deprecated` as a
  syntax error; that message is left to TS-DOC-003 so it keeps its SHOULD level.
- **Self-compliance:** enabling `noImplicitReturns` in `tsconfig.base.json` and
  documenting `@throws` on Registry functions made this repository pass every
  deterministic requirement.
- **Follow-up:** npm trusted publishing must be configured for
  `@nardini/nes-gates-typescript` before its first release.
