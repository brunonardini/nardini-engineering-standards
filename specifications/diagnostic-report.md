# Diagnostic Report

Version: **1.0.0**. Normative keywords, shared types, security restrictions and
version policy are defined in [the protocol conventions](README.md).


## 1. Purpose

A Diagnostic Report is the canonical JSON representation of a NES assessment run. It separates discovered project facts from conclusions, preserves every assessment, declares the planned evaluation scope, and exposes execution status, mandatory compliance and incomplete coverage. Terminal text, Markdown and future integrations are views of this data; no renderer may silently change its meaning.

## 2. Data model

| Property | Type | Required |
| --- | --- | --- |
| `schemaVersion` | SemVer string | Yes |
| `id` | string | Yes |
| `doctor` | canonical domain identifier | Yes |
| `execution` | Execution | Yes |
| `versions` | Versions | Yes |
| `project` | Project | Yes |
| `discovery` | Discovery | Yes |
| `requirements` | RequirementSnapshot[] | Yes |
| `assessmentPlan` | AssessmentPlanEntry[] | Yes |
| `assessments` | AssessmentResult[] | Yes |
| `summary` | Summary | Yes |
| `coverage` | ReportCoverage | Yes |
| `limitations` | Limitation[] | Yes |
| `recommendations` | Recommendation[] | No |
| `derivedFrom` | report ID | No |
| `candidateResolutions` | CandidateResolution[] | No |

Execution: required `status`, `mode` (`read-only`, `trusted`), `startedAt`; optional `durationMs`. Trusted mode is still read-only with respect to intentional project modifications; it denotes explicit authorization for checks that execute project code, not a sandbox or a security guarantee.

Versions: required `engine`, `registry` (SemVer) and `standards` (map of domain ID to SemVer). If registry resolution failed, a report cannot pretend to have resolved it: allow `registry: null` only when execution is `failed` or `partial`, with explicit limitation; `standards` may be empty in that case. Project: required `root` (normally `.`), optional `name`, `revision` (opaque source-control revision when available). Never imply that a revision uniquely identifies a dirty working tree.

Discovery: required object, with optional `technologies` (array of `{id, declaredVersion?, resolvedVersion?, scope?}`), `configurations` (array of `{type, path}`), `packageManager` (`{name, version?}`), `workspace` (`{detected, packages?}`). Scope may distinguish multiple dependency versions across packages. `declaredVersion` may be a range; `resolvedVersion` is the observed version. Omit unknown observations. A discovery fact is not a compliance conclusion.

RequirementSnapshot: required `id`, `level`, `strategies` (nonempty array of `{id, type, purpose}`); optional `severity`. Snapshots must agree with canonical requirements from the resolved registry when available. This minimal snapshot lets report consumers verify aggregation without downloading the registry. Keep descriptions and code out of the report by default.

AssessmentPlanEntry: required `requirementId`, `strategyId`, `scope`, `applicability` (`applicable`, `not_applicable`, `unknown`). The triple of requirement, strategy and scope is unique. Every selected requirement must have at least one plan entry for each strategy, including unresolved scope discovery represented explicitly at the enclosing scope. Every planned entry must have a corresponding result, even if that result is NOT_EVALUATED or ERROR. Unplanned results are invalid. All verification strategies are required for each applicable assessed scope. Plan scope must represent the intended coverage, not merely the files successfully evaluated. If target discovery cannot establish the complete scope, global discovery coverage is unresolved. Validators verify declared completeness and consistency, not factual completeness of filesystem discovery.

## 3. Report coverage

ReportCoverage has required `scopeDiscovery` and `deterministic`, `heuristic`, `semantic` statuses (CoverageStatus or `not_applicable` for strategy types with no applicable planned evaluations). `scopeDiscovery` uses CoverageStatus and cannot be `not_applicable`. Derive strategy coverage from applicable planned results: all complete yields complete; no units evaluated yields none when known; mixed complete/partial/unperformed yields partial when known; unknown coverage that prevents a reliable conclusion yields unknown. A strategy type with no applicable entries but unresolved applicability is unknown, not not_applicable. No combined percentage or synthetic quality score. Do not add overlapping file counts across strategies. Report-wide limitations must include material discovery or evaluation gaps.

## 4. Summary and aggregation

Summary contains required `compliance`, `requirements` and `findings` count objects. Requirement counts: `total`, `passed`, `failed`, `notApplicable`, `unresolved`; these mutually exclusive counts sum to `total`, counting unique selected requirement IDs, not assessments. Finding counts: `violations`, `candidates`, `observations`; count raw preserved findings by kind, not just unresolved candidates. Candidate resolution counts are optional separate data; never silently subtract resolved candidates from raw counts.

For each requirement, resolve the outcomes across its planned scopes and required verification strategies in this order:

1. If a verified violation exists, classify the requirement as failed. Preserve any pending coverage and contradictions.
2. Otherwise, if applicability, intended scope, required verification or relevant evidence remains unresolved, classify it as unresolved.
3. Otherwise, if no scope is applicable and non-applicability is confirmed, classify it as not applicable.
4. Otherwise, if all applicable required verification results PASS with complete coverage, classify it as passed.

Candidate-discovery strategies alone never establish pass/fail. An unresolved candidate bearing on a required verification must prevent a positive conclusion unless it has been resolved or an independently documented complete verification demonstrably covers it. Conflicting verification outcomes for the same scope and strategy must be flagged in report limitations; never use a later PASS to silently erase a verified FAIL. Do not require duplicate candidate-discovery work to establish compliance if the applicable verification is complete and relevant candidates are resolved.

Overall compliance uses the following deterministic precedence:

1. Any confirmed MUST violation => `non_compliant`, even when other mandatory checks remain pending.
2. Otherwise, unresolved MUST requirements, unresolved scope discovery, or unavailable required registry context => `undetermined`.
3. Otherwise, if no selected requirement is applicable and none has unresolved applicability => `not_applicable`.
4. Otherwise => `compliant` with respect to mandatory requirements in the declared scope; SHOULD and MAY failures remain recommendations/observations and do not block mandatory compliance.

If scope discovery is incomplete, mandatory compliance cannot be asserted. Unresolved optional applicability alone does not prevent mandatory compliance when at least one applicable requirement is known and all mandatory checks are complete, but it does prevent claiming that nothing applies. An empty plan is valid only if the report explicitly establishes no selected/applicable requirements, or documents a failed/incomplete resolution; it is never evidence of compliance by itself. Execution status and compliance are separate: a completed run can find violations or require semantic review, and an operationally incomplete run can still prove non-compliance. Summary and coverage MUST be recomputed by a shared pure aggregation helper; supplied values that disagree with computed values are invalid. Structural schema validation alone cannot establish these invariants.

## 5. Candidate resolution and derived reports

A skill or human reviewer may enrich a CLI report by creating a new report ID and setting `derivedFrom` to the original report ID. Original report and original assessment/finding objects remain unchanged. Preserve source discovery, versions and original scope; additions must stay within that scope and reference the same requirement/strategy definitions. Add semantic assessment results, candidate resolutions, limitations and recommendations; recompute summary and coverage. An unperformed original assessment may be satisfied for aggregation by a completed additional result for the same plan entry, but the original unperformed record remains in provenance. Do not erase unresolved results that remain relevant. If project content or registry version changed, perform a new assessment rather than merge incompatible evidence. Source revision can help detect changes but is not sufficient for dirty trees; explicitly document inability to verify snapshot consistency.

CandidateResolution: required `candidateId`, `assessmentId` (new verification result), `status` (`confirmed`, `dismissed`, `unresolved`); optional `findingId` and `rationale`. A confirmed candidate must reference a new violation finding; dismissal requires evidence/rationale explaining why the candidate is not a violation. Candidate and assessment must belong to the same requirement and compatible scope. At most one resolution per candidate in a derived report. No resolution is equivalent to unresolved. Candidate counts remain visible independently from confirmed violations. Derived integrity requires access to the original report; expose validation against the supplied original and never claim preservation was verified without it.

## 6. Example report

The following report uses the requirement definitions in the Engineering Requirement and Assessment Result specifications. It is illustrative of the full contract; fixtures must store the complete objects, not textual placeholders.

```json
{
  "schemaVersion": "1.0.0",
  "id": "report-001",
  "doctor": "typescript",
  "execution": {"status": "completed", "mode": "read-only", "startedAt": "2026-12-07T17:00:00Z", "durationMs": 1532},
  "versions": {"engine": "1.0.0", "registry": "1.0.0", "standards": {"typescript": "1.0.0"}},
  "project": {"name": "example-api", "root": "."},
  "discovery": {"technologies": [{"id": "typescript", "resolvedVersion": "5.9.3"}]},
  "requirements": [
    {"id": "TS-DOC-001", "level": "MUST", "strategies": [{"id": "syntax", "type": "deterministic", "purpose": "verification"}]},
    {"id": "TS-DOC-002", "level": "MUST", "strategies": [{"id": "redundancy-detection", "type": "heuristic", "purpose": "candidate-discovery"}, {"id": "semantic-review", "type": "semantic", "purpose": "verification"}]}
  ],
  "assessmentPlan": [
    {"requirementId": "TS-DOC-001", "strategyId": "syntax", "scope": {"type": "package", "path": "packages/api"}, "applicability": "applicable"},
    {"requirementId": "TS-DOC-002", "strategyId": "redundancy-detection", "scope": {"type": "package", "path": "packages/api"}, "applicability": "applicable"},
    {"requirementId": "TS-DOC-002", "strategyId": "semantic-review", "scope": {"type": "package", "path": "packages/api"}, "applicability": "applicable"}
  ],
  "assessments": [
    {
      "schemaVersion": "1.0.0", "id": "assessment-001", "requirementId": "TS-DOC-001", "strategyId": "syntax", "status": "FAIL",
      "scope": {"type": "package", "path": "packages/api"},
      "evaluator": {"type": "quality-gate", "id": "typescript.documentation.syntax"},
      "findings": [{"id": "finding-001", "kind": "violation", "severity": "low", "message": "Invalid TSDoc syntax.", "evidence": [{"type": "diagnostic", "description": "Parser reported an unsupported tag."}]}],
      "evidence": [], "coverage": {"status": "complete", "unit": "file", "discovered": 120, "evaluated": 120, "excluded": 0}
    },
    {
      "schemaVersion": "1.0.0", "id": "assessment-002", "requirementId": "TS-DOC-002", "strategyId": "redundancy-detection", "status": "REVIEW_REQUIRED",
      "scope": {"type": "package", "path": "packages/api"}, "evaluator": {"type": "heuristic", "id": "typescript.documentation.redundancy"},
      "findings": [{"id": "finding-002", "kind": "candidate", "severity": "low", "message": "Potentially redundant documentation.", "evidence": [{"type": "source", "description": "Comment closely resembles the function name."}]}],
      "evidence": [], "coverage": {"status": "complete", "unit": "file", "discovered": 120, "evaluated": 120, "excluded": 0},
      "limitations": [{"code": "SEMANTIC_REVIEW_REQUIRED", "message": "Verification remains necessary."}]
    },
    {
      "schemaVersion": "1.0.0", "id": "assessment-003", "requirementId": "TS-DOC-002", "strategyId": "semantic-review", "status": "NOT_EVALUATED",
      "scope": {"type": "package", "path": "packages/api"}, "evaluator": {"type": "engine", "id": "nes-core"},
      "findings": [], "evidence": [], "coverage": {"status": "none"},
      "limitations": [{"code": "SEMANTIC_REVIEW_REQUIRED", "message": "Semantic assessment was not performed."}]
    }
  ],
  "summary": {"compliance": "non_compliant", "requirements": {"total": 2, "passed": 0, "failed": 1, "notApplicable": 0, "unresolved": 1}, "findings": {"violations": 1, "candidates": 1, "observations": 0}},
  "coverage": {"scopeDiscovery": "complete", "deterministic": "complete", "heuristic": "complete", "semantic": "none"},
  "limitations": [{"code": "SEMANTIC_REVIEW_REQUIRED", "message": "The semantic requirement remains unresolved."}]
}
```

## 7. Exit-code contract

Command-line producers map report outcomes to process exit codes. A diagnostic is informational and read-only by default: exit `0` for a normally completed diagnostic, even when violations or planned semantic-review gaps are reported, and `1` for an operational failure or operationally incomplete execution. In enforcement mode, operational status takes precedence; then exit `2` for non-compliance, `3` for undetermined compliance and `0` for compliant or not applicable. Invalid invocations exit `64` (EX_USAGE) before any assessment runs. A completed deterministic run with deliberately unperformed semantic checks is not itself an operational failure. Enforcement reuses the same aggregation as diagnostics. No report renderer or exit-code mapping may invent assessments.


## Validation conventions

`coverage.scopeDiscovery` is the producer's declared input; strategy coverage and
summary are recomputed. Incomplete discovery preserves confirmed failures and
leaves other requirement conclusions unresolved. No helper claims to verify
filesystem discovery.

Use `REGISTRY_UNAVAILABLE` for failed registry resolution,
`NO_REQUIREMENTS_SELECTED` for explicitly empty selection, or
`RESOLUTION_INCOMPLETE` when selection failed. Contradictions require a
`CONTRADICTORY_RESULTS` limitation whose `requirementId` names the affected
requirement; message text is never interpreted.
Derived reports require `SNAPSHOT_UNVERIFIED` documenting inability to independently
verify dirty-tree snapshot consistency. Without a supplied original, validation
returns a `PROVENANCE_UNVERIFIED` warning and does not claim preservation.

A complete independent verification may cover an unresolved candidate with
supporting evidence whose code is `CANDIDATE_COVERED` and whose `observed` value
is the candidate ID. This explicit linkage does not replace substantive evidence.
Candidate resolutions use exact normalized scope identity in v1; broader scope
reasoning is not inferred. Confirmed resolutions link the new violation finding
back through `candidateId`. Derived enrichment adds semantic verification within
the original plan; a new deterministic execution requires a new assessment run.
Original records, selection, discovery, versions, limitations and recommendations
are preserved. Unperformed records may be superseded for aggregation, but executed
ERROR or REVIEW_REQUIRED records remain relevant.
