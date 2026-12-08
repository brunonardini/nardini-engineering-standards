# Assessment Specifications v1 implementation report

Implementation date: December 7, 2026. Protocol version: 1.0.0.
The supplied `spec.md` remains unchanged.

## Architecture and decisions

The implementation stays in nes-core, with no Registry package dependency and no
CLI consumer command changes. Draft 2020-12 schemas are canonical for structure;
normative Markdown defines behavior. TypeScript structures are generated using
pinned json-schema-to-typescript. Vocabulary aliases index generated structures
rather than maintaining parallel enums.

Ajv2020 uses bundled local schemas and formats, without remote resolution, coercion
or defaults. Runtime schemas are copied from canonical sources during core builds.
YAML uses the existing dependency version as an explicit runtime dependency, with
bounded parsing, unique keys, JSON-compatible values and unsupported-tag rejection.
Validation diagnostics distinguish unsupported versions, structural failures and
semantic inconsistencies. Unresolved assessments remain valid report data.

Registry validation accepts supplied catalogs and document mappings rather than
reading or fetching untrusted paths. Domain/alias uniqueness, registry-global
requirement IDs, strategies, replacements and supplied standard references are
checked. Default selection excludes deprecated requirements.

Aggregation is pure and preserves failures, raw candidate counts, scope identity
and incomplete verification. Mandatory failures take precedence over unresolved
checks; SHOULD and MAY failures do not determine mandatory non-compliance.
Derived validation checks the supplied original and preserves original evidence.
No original means an explicit provenance warning.

## Interpretations and compatibility

- Report snapshots may omit severity. The supplied report example does so even
  where canonical severity is low. Omission is not interpreted as an asserted
  medium baseline. Canonical context supplies the real default for violation
  override checks; an explicitly supplied snapshot severity must agree.
- Scope discovery coverage is a producer declaration because filesystem discovery
  is outside this work item. Strategy coverage and summary are recomputed.
- Candidate scope compatibility uses exact normalized scope identity; the helper
  does not infer broader scope coverage. Independent complete verification can
  explicitly link supporting evidence to a candidate through CANDIDATE_COVERED.
- Documented limitation codes identify exclusions, registry-resolution failures,
  empty selections, contradictions and snapshot uncertainty. MAY violation evidence
  identifies an applicable conditional obligation. These are declaration contracts,
  not proof of factual truth.
- Derived reports document snapshot uncertainty and add semantic verification
  within the preserved plan. New deterministic execution requires a separate run.
- Schemas are bundled with core rather than the Registry, preserving the existing
  four-pillar Registry distribution and independent release boundaries.
- Generation replaces the generator's unsupported @minItems comment tag with
  ordinary prose, preserving repository TSDoc syntax validation.

No speculative infrastructure or changes to publication authorization were needed.
A minor nes-core changeset records the distributable API addition. Registry and CLI
have no direct changesets; normal Changesets dependency propagation remains intact.

## Acceptance criteria evidence

| Criterion | Evidence |
| --- | --- |
| Three English normative specifications | `specifications/engineering-requirement.md`, `assessment-result.md`, `diagnostic-report.md`; shared conventions in `specifications/README.md`. |
| Four versioned Draft 2020-12 root schemas | `schemas/v1/`, with local common definitions and stable 1.0.0 IDs. Ajv compilation exercises all references. |
| Reproducible generated engine contracts | `src/generated/`, generation verification, isolated stale/missing/obsolete-output tests and built-schema integration test. |
| Separate structural and semantic validators | `contracts/structural.ts` and `contracts/validation.ts`; independent structural-versus-semantic failure tests. |
| Aggregation and derived integrity | `contracts/aggregation.ts`; table-driven compliance, coverage, contradiction, candidate and source-preservation tests. |
| Valid/invalid fixtures and domain independence | Complete original/derived JSON, normative YAML, Python requirement, invalid JSON and table-driven malformed/untrusted documents. |
| Normative examples protected against drift | Tests compare every normative YAML/JSON example with validated fixture data and round-trip supported serialization. |
| Scripts and CI integration | Root generation/verification commands, core build verification, explicit CI step, schema-aware core cache inputs. |
| AGENTS maintenance guidance | Canonical sources, contract/security boundaries, generation and independent releases documented. |
| README reflects implementation | Contract overview, current architecture, directory separation, commands and planned features documented. |
| Scope exclusions preserved | No Doctor execution, production standard, AI integration, registry downloading, remediation or publication added. |
| Reviewable implementation report | This report records changed files, decisions, validation, interpretations and remaining limits. |

The contract suite covers Section 9.1: unsupported versions/properties/enums;
invalid and duplicate IDs; catalog/YAML safety; strategy restrictions; unknown
applicability; invalid PASS/FAIL/non-applicability/unperformed/error states;
coverage counts and exclusions; scope/location safety; missing/orphan/duplicate
results; mandatory/recommended/optional aggregation; incomplete discovery and
registry context; multiple packages; contradictory outcomes; summary/coverage
tampering; derived preservation; confirmed/dismissed/unresolved candidates;
serialization and stale generation.

## Commands actually executed

Runtime: Node.js 26.14.0 and pnpm 12.26.0, using repository-local pinned tools
through WSL. The ordinary sandbox denied WSL access; approved escalation provided
access to this authorized checkout. No automatic approval rejection occurred.

| Command | Final result |
| --- | --- |
| `pnpm install --frozen-lockfile` | Passed; lockfile current and supply-chain policy checks passed. |
| `pnpm generate:contracts` | Passed; checked-in output regenerated reproducibly. |
| `pnpm validate:contracts` | Passed; output agrees with schemas. |
| `pnpm lint` | Passed, zero warnings. |
| `pnpm typecheck` | Passed across all three packages. |
| `pnpm test` | Passed: 111 core, 18 CLI and 4 Registry tests. |
| `pnpm test:scripts` | Passed: 9 release-safety tests using stubs; no real submission. |
| `pnpm build` | Passed across all three packages. |
| `pnpm validate:registry` | Passed; integrity check executed uncached. |
| `pnpm validate:repository` | Passed; package/release boundaries verified. |
| `git diff --check` | Passed. |

Turborepo reused local cached results for unchanged tasks, including Registry
tests/build/typecheck. Changed core and dependent CLI tasks ran against the new
inputs. Remote caching is unconfigured. Contract tests execute offline. No staging,
approval or publication command was used; release tests inject stubbed submissions.

During development, the first contract run exposed omitted snapshot severity in
the supplied example. The final implementation handles it explicitly as described
above. All listed final results are from successful runs after the relevant fixes.

## Modified and added files

- Updated `AGENTS.md`, `README.md`, `package.json`, `pnpm-workspace.yaml`,
  `pnpm-lock.yaml`, `turbo.json`, `.github/workflows/ci.yml`.
- Added `.changeset/assessment-specifications.md` for nes-core.
- Added four normative Markdown files under `specifications/`.
- Added `schemas/v1/{common,engineering-requirement,engineering-catalog,
  assessment-result,diagnostic-report}.schema.json`.
- Updated `packages/nes-core/package.json` and `src/index.ts`.
- Added `packages/nes-core/scripts/contracts.mjs`.
- Added `packages/nes-core/src/contracts/{structural,validation,aggregation,types}.ts`.
- Added four schema-generated TypeScript files under
  `packages/nes-core/src/generated/`.
- Added `packages/nes-core/test/contracts.test.ts` and fixtures:
  `syntax.yaml`, `semantic.yaml`, `catalog.yaml`, `python.yaml`,
  `violation.json`, `candidate.json`, `report.json`, `derived-report.json`,
  and `invalid/{unknown-version,unknown-field,unsafe-path}.json`.
- Added this implementation report. The pre-existing untracked work-item
  `specs/001-assessment-specifications/spec.md` was read and preserved.

## Limits and remaining human review

Validation verifies declared structure and consistency, not evidence truth,
authenticity, actual filesystem completeness, semantic correctness or dirty-tree
snapshot identity. Supply originals for provenance preservation and complete
registry context for canonical agreement. Filesystem callers must enforce
containment. No evidence-construction helpers were added, so no automatic redaction
or claims of secret detection are provided.

Human review should confirm the documented interpretation choices and public API
before merging. Production standards, Doctor execution, trusted check/condition
resolution, discovery, registry fetching, consumer commands and AI integrations
remain future work. No version application, commit, remote CI run, packaging
publication or account configuration was performed.
