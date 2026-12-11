# Assessment Result

Version: **1.0.0**. Normative keywords, shared types, security restrictions and
version policy are defined in [the protocol conventions](README.md).


## 1. Purpose and scope

An Assessment Result records one strategy's evaluation of one requirement in one declared scope. It preserves observations, evidence, coverage, limitations and evaluator provenance. Multiple results for the same requirement are expected across packages, scopes and strategies. Scope is not implicit: a result for a file or package never proves repository-wide compliance by itself.

## 2. Data model

| Property | Type | Required |
| --- | --- | --- |
| `schemaVersion` | SemVer string | Yes |
| `id` | string | Yes |
| `requirementId` | requirement ID | Yes |
| `strategyId` | identifier | Yes |
| `status` | AssessmentStatus | Yes |
| `scope` | Scope | Yes |
| `evaluator` | Evaluator | Yes |
| `findings` | Finding[] | Yes |
| `evidence` | Evidence[] | Yes |
| `coverage` | Coverage | Yes |
| `limitations` | Limitation[] | No |
| `durationMs` | nonnegative number | No |

Scope: required `type` (`repository`, `workspace`, `package`, `configuration`, `file`, `symbol`) and `path`; `symbol` is required for symbol scope and otherwise omitted. Use the same normalized scope identity throughout a report (type, path, symbol if present). Scope identifiers must not rely on machine-specific absolute paths.

Evaluator: required `type` (`quality-gate`, `heuristic`, `agent`, `human`, `engine`), `id`; optional `version`, `provider`, `model`. `engine` represents a scheduled but unperformed evaluation, an operational error, or non-applicability that the engine established from a registered applicability condition (`NOT_APPLICABLE`, with evidence); it does not claim to have performed any assessment. A deterministic quality gate uses `quality-gate`, a heuristic check uses `heuristic`, and completed semantic assessment uses `agent` or `human`. Provider and model metadata are optional and never invented.

## 3. Status semantics and invariants

| Status | Meaning |
| --- | --- |
| `PASS` | Verification confirms compliance throughout the declared scope. |
| `FAIL` | Verification confirms at least one violation. |
| `NOT_APPLICABLE` | Evidence confirms the requirement does not apply to this scope. |
| `NOT_EVALUATED` | Evaluation was not performed; include a limitation. |
| `REVIEW_REQUIRED` | More evidence or contextual interpretation is needed. |
| `ERROR` | Execution began but could not complete correctly; include a limitation. |

- PASS requires complete coverage, supporting evidence, a verification strategy, and no confirmed violation or unresolved candidate in that result.
- FAIL requires at least one `violation` finding supported by evidence. Partial coverage does not erase a verified violation.
- Candidate-discovery results may use `REVIEW_REQUIRED` when candidates exist, or `NOT_EVALUATED` only when not run, or `ERROR` when execution fails, or `NOT_APPLICABLE` with proof. When candidate discovery runs successfully with no candidates, represent it as `REVIEW_REQUIRED` with an explicit limitation that verification is still needed. This is not a violation or compliance claim.
- NOT_APPLICABLE requires evidence of non-applicability and cannot contain violations or unresolved candidates. Coverage may be `none` when no evaluation units are applicable; applicability evidence is still required.
- NOT_EVALUATED requires `none` coverage, no violation findings and a reason. ERROR requires a reason and may record observations/candidates and partial coverage; use FAIL with limitations for any separately completed verification that proves a violation.
- An optional MAY practice not adopted is not itself a violation. For MAY, only an applicable conditional obligation can produce a violation; such a result does not determine overall mandatory compliance.
- `WARN` is a presentation label, not an AssessmentStatus. A SHOULD violation is still FAIL in machine data; the text reporter can render it as WARN.
- Severity and requirement level are independent. Contextual severity overrides require a short justification and preserve the original default severity where the override is present.

## 4. Findings

| Property | Type | Required |
| --- | --- | --- |
| `id` | string | Yes |
| `kind` | FindingKind | Yes |
| `severity` | Severity | Yes |
| `message` | string | Yes |
| `location` | Location | No |
| `expected` | JSON value | No |
| `actual` | JSON value | No |
| `evidence` | Evidence[] | Yes |
| `recommendation` | Recommendation | No |
| `remediation` | object | No |
| `defaultSeverity` | Severity | No |
| `severityRationale` | string | No |
| `candidateId` | string | No |

`remediation.type` is `automatic`, `assisted` or `manual`; optional `fixId` references a registered remediation implementation, never an arbitrary shell command. An automatic remediation requires `fixId`. Diagnostics never apply remediation; applying it is a separate, explicit operation. A confirmed violation requires nonempty evidence; candidate evidence should explain why investigation is warranted. `candidateId`, when used in a derived report, links a new finding to an original candidate. When `defaultSeverity` differs from `severity`, require `severityRationale`.

## 5. Evidence

Evidence has required `type` (`configuration`, `dependency`, `source`, `diagnostic`, `execution`, `semantic`) and nonempty `description`, optional `location`, `observed` (JSON value), `code` (diagnostic identifier). Evidence must be sufficiently specific to substantiate the conclusion, without including entire files, secrets or unnecessary code excerpts. Semantic evidence must connect the conclusion to observed implementation, tests, contracts or specifications; a model's unsupported assertion is not sufficient. The schema validates evidence structure, not the truth of its contents.

## 6. Coverage

Coverage has required `status`; optional `unit`, `discovered`, `evaluated`, `excluded`. `unit` identifies the count basis (e.g. file, symbol, package, configuration). If any count is supplied, all three counts and `unit` MUST be supplied. Excluded units are a subset of discovered units; evaluated units are disjoint from excluded units. Thus `evaluated + excluded <= discovered`. Complete counted coverage requires `evaluated + excluded = discovered`; partial counted coverage requires `0 < evaluated < discovered - excluded`; none requires `evaluated = 0` when counts exist. Unknown coverage may have no counts. Uncounted complete/partial coverage requires a meaningful scope and evidence/limitations explaining completeness. Exclusions must have documented reasons; required but inaccessible units are unresolved, not exclusions. Coverage describes a specific strategy, not all strategies or the entire repository.

## 7. Example: verified violation

```json
{
  "schemaVersion": "1.0.0",
  "id": "assessment-001",
  "requirementId": "TS-DOC-001",
  "strategyId": "syntax",
  "status": "FAIL",
  "scope": {"type": "package", "path": "packages/api"},
  "evaluator": {"type": "quality-gate", "id": "typescript.documentation.syntax", "version": "1.0.0"},
  "findings": [{
    "id": "finding-001",
    "kind": "violation",
    "severity": "low",
    "message": "Invalid TSDoc syntax.",
    "location": {"file": "packages/api/src/users.ts", "line": 24},
    "evidence": [{"type": "diagnostic", "description": "The TSDoc parser reported an unsupported tag."}],
    "recommendation": {"summary": "Correct the unsupported tag."},
    "remediation": {"type": "manual"}
  }],
  "evidence": [],
  "coverage": {"status": "complete", "unit": "file", "discovered": 120, "evaluated": 120, "excluded": 0},
  "durationMs": 42
}
```

## 8. Example: heuristic candidate

```json
{
  "schemaVersion": "1.0.0",
  "id": "assessment-002",
  "requirementId": "TS-DOC-002",
  "strategyId": "redundancy-detection",
  "status": "REVIEW_REQUIRED",
  "scope": {"type": "package", "path": "packages/api"},
  "evaluator": {"type": "heuristic", "id": "typescript.documentation.redundancy", "version": "1.0.0"},
  "findings": [{
    "id": "finding-002",
    "kind": "candidate",
    "severity": "low",
    "message": "Potentially redundant documentation.",
    "location": {"file": "packages/api/src/users.ts", "symbol": "getUserById", "line": 24},
    "evidence": [{"type": "source", "description": "The comment closely resembles the function name."}]
  }],
  "evidence": [],
  "coverage": {"status": "complete", "unit": "file", "discovered": 120, "evaluated": 120, "excluded": 0},
  "limitations": [{"code": "SEMANTIC_REVIEW_REQUIRED", "message": "Candidate discovery does not establish semantic compliance."}]
}
```


## Validation conventions

Excluded counts require an `EXCLUSION_REASON` limitation. MAY violations require
assessment evidence with code `CONDITIONAL_OBLIGATION` establishing the conditional
obligation. These codes explain declarations; validators cannot establish their
truth. Severity defaults apply to canonical requirements. Report snapshots may omit
severity; validators enforce canonical overrides when the baseline is known.
For confirmed violations, known canonical severity is checked even when the
snapshot omits it; omitted snapshot severity is not an asserted override.
