# NES Assessment Specifications v1

- **Work item:** 001 — Assessment Specifications
- **Project:** Nardini Engineering Standards (NES)
- **Repository:** `brunonardini/nardini-engineering-standards`
- **Status:** Proposed implementation specification
- **Target contract version:** `1.0.0`
- **License:** MIT
- **Language:** English

## 1. Context and purpose

NES is a Standards as Code ecosystem inspired by Infrastructure as Code and Policy as Code. It transforms engineering standards into versioned, distributable, executable and verifiable assets for human-driven and agentic software development. Its four pillars are:

| Pillar | Responsibility |
| --- | --- |
| Engineering Standards | Canonical engineering requirements and supporting rationale. |
| Agent Rules | Concise instructions derived from those requirements. |
| Agent Skills | Reusable, specialized workflows, including semantic assessment. |
| Engineering Quality Gates | Trusted, executable checks for objective requirements. |

NES Engine (`nes-cli`, `nes-core`) and NES Registry (`nes-registry`) have independent release lifecycles. The engine consumes versioned registry content without embedding or statically depending on a specific registry release. The project aims to support commands such as `nes doctor typescript` (alias `ts`) and an agent skill named `nes-doctor-typescript`. The CLI will perform deterministic checks without an LLM; the skill will complement those checks with semantic assessment. The invocation syntax of the skill depends on the agent host. Both will use the same requirements and report contracts.

This work item defines the foundation for those future capabilities. It does not implement the Doctor or the TypeScript standard. The contracts are domain-, language-, framework-, model- and provider-independent.

## 2. Objective and scope

Deliver three normative specifications, corresponding machine-readable JSON Schemas, generated TypeScript contracts, structural and semantic validators, fixtures and contract tests:

1. **Engineering Requirement** — what must be assessed.
2. **Assessment Result** — what was observed in a particular assessment.
3. **Diagnostic Report** — what is known about the assessed project and what remains unresolved.

Update `AGENTS.md` and `README.md` to describe the actual implemented architecture, commands and boundaries. Preserve existing relevant content and follow applicable repository instructions.

### In scope

- Normative definitions, structural contracts and version compatibility.
- Requirements and domain catalog validation, including cross-reference integrity.
- Assessment results, findings, evidence, scope, coverage and evaluator provenance.
- Report aggregation, execution status, compliance and derived-report integrity.
- Valid and invalid examples, automated contract tests, reproducible type generation and validation.
- Integration with existing workspace scripts and quality gates.

### Out of scope

- Production TypeScript/TSDoc requirements or quality gates. Examples in this work item are fixtures only.
- Doctor CLI execution, project discovery implementation, registry downloading, adapters, skills or agent integrations.
- Installation, synchronization, automatic fixes, waivers, scoring, historical comparison, SARIF, dynamic plugins or remote code execution.
- New release infrastructure or npm publishing; preserve the existing independent versioning strategy.
- A general-purpose applicability expression language.

## 3. Architecture and deliverables

Target structure (adapt package locations to existing conventions without changing the public contract):

```text
specs/001-assessment-specifications/spec.md
specifications/
  README.md
  engineering-requirement.md
  assessment-result.md
  diagnostic-report.md
schemas/v1/
  engineering-requirement.schema.json
  assessment-result.schema.json
  diagnostic-report.schema.json
  engineering-catalog.schema.json
packages/nes-core/                 # or existing appropriate contracts location
  ... generated types, validators, aggregation helpers, fixtures and tests
AGENTS.md
README.md
```

The engineering catalog schema is a supporting schema, not a fourth fundamental specification. Shared schema definitions may be factored into additional local files if useful. Keep `specs/` (development work items), `specifications/` (normative NES protocol), `schemas/` (structural contracts), and `standards/` (distributed engineering content) conceptually distinct.

JSON Schema Draft 2020-12 is the canonical source of truth for data structure. Normative Markdown defines behavioral semantics not captured by schemas. Generate TypeScript types from the schemas; do not maintain parallel handwritten structural definitions. Use Ajv (2020-12 implementation), a safe YAML parser for requirement/catalog documents, and Vitest where consistent with the repository. Reuse existing dependencies and tooling when equivalent. Structural validation and cross-object semantic validation are separate responsibilities. No remote schema fetching at runtime; resolve trusted schema references locally. All checked-in generated types must be reproducible and verified against their source schemas.

## 4. Shared conventions

Normative keywords MUST, MUST NOT, SHOULD, SHOULD NOT and MAY follow RFC 2119 and RFC 8174 when capitalized. Requirements store only `MUST`, `SHOULD` or `MAY`; negative obligations are expressed in their normative descriptions. MUST indicates an obligation, SHOULD a recommendation permitting justified departure, MAY an optional practice.

### 4.1 Versions and compatibility

All three root contracts and the catalog carry `schemaVersion: "1.0.0"`. Use SemVer for published contract versions; independently record engine, registry and domain standard versions. The schema directory `v1` denotes the major contract family. For the initial implementation accept only the explicitly supported version; unknown versions produce a clear unsupported-version error, never silent fallback. Future compatible versions require explicit support and tests; incompatible structural or behavioral changes require a major version. Versioned `$id` values must be unique and stable, with no assumption that the URI is fetchable. Document the version policy in `specifications/README.md`.

Requirement identifiers match `^[A-Z][A-Z0-9]*-[A-Z][A-Z0-9]*-[0-9]{3,}$`; they are globally unique within a registry, immutable for editorial changes, and never reused. A fundamentally different requirement receives a new identifier. IDs of strategies are unique within a requirement; assessment IDs are unique within a report; finding IDs are unique within a report. Opaque identifiers for reports and assessments do not imply content hashes or persistent identity across independent runs.

### 4.2 Structural conventions

Use camelCase for JSON properties, lower-case kebab-case for domain/category/strategy identifiers, and the enumerations defined below. Root objects and defined nested objects reject unknown properties in v1; arbitrary JSON values are allowed only in explicitly designated value fields. Strings required as identifiers, titles, messages or descriptions must be nonempty. Counts are nonnegative integers; line and column numbers are positive one-based integers; duration is a nonnegative number in milliseconds. Timestamps are RFC 3339 date-time strings with offsets; producers SHOULD emit UTC. Optional fields are omitted when unknown, not fabricated. Paths are normalized repository-relative POSIX paths (`.` for the root), not absolute paths or paths escaping the repository. Schema and semantic validation must reject unsafe paths, including traversal; consumers must also enforce containment during filesystem access. Use JSON Pointer (RFC 6901) for structured configuration locations when available.

### 4.3 Common value types

| Name | Definition |
| --- | --- |
| RequirementLevel | `MUST`, `SHOULD`, `MAY` |
| Severity | `critical`, `high`, `medium`, `low`, `info` |
| AssessmentType | `deterministic`, `heuristic`, `semantic` |
| AssessmentStatus | `PASS`, `FAIL`, `NOT_APPLICABLE`, `NOT_EVALUATED`, `REVIEW_REQUIRED`, `ERROR` |
| CoverageStatus | `complete`, `partial`, `unknown`, `none` |
| FindingKind | `violation`, `candidate`, `observation` |
| ExecutionStatus | `completed`, `partial`, `failed` |
| ComplianceStatus | `compliant`, `non_compliant`, `undetermined`, `not_applicable` |

`Recommendation`: required nonempty `summary`, optional `guidance` (nonempty string). `Limitation`: required nonempty `code` and `message`. `Location`: required `file` when a location object is present; optional `line`, `column`, `symbol`, `pointer`; column requires line. A finding may omit location if no concrete file applies, but evidence must explain the affected scope. `Reference`: required `type` (`standard` or `external`) and `target`; standard targets are relative to the canonical standards root, external targets use HTTP(S). Do not fetch references automatically.

## 5. Specification 01 — Engineering Requirement

### 5.1 Purpose

An Engineering Requirement is the smallest identifiable normative engineering obligation or recommendation. It defines expected behavior, applicability and evaluation strategies, without embedding executable check logic. YAML is the authoring format; parse to JSON-compatible data before validation. Each requirement is authored once; supporting Markdown explains rationale and examples, rules derive concise instructions, skills orchestrate evaluation and quality gates implement trusted checks. Avoid duplicating independently maintained normative lists.

### 5.2 Data model

| Property | Type | Required | Meaning |
| --- | --- | --- | --- |
| `schemaVersion` | SemVer string | Yes | Contract version. |
| `id` | requirement ID | Yes | Stable global identifier. |
| `title` | string | Yes | Concise title. |
| `description` | string | Yes | Normative definition. |
| `level` | RequirementLevel | Yes | Obligation level. |
| `category` | identifier | Yes | Domain-local classification. |
| `assessment` | object | Yes | Contains nonempty `strategies` array. |
| `applicability` | object | No | Condition identifier and optional JSON-object `parameters`. |
| `severity` | Severity | No | Default impact when violated; default `medium` if omitted. |
| `recommendation` | Recommendation | No | Baseline remediation guidance. |
| `references` | Reference[] | No | Supporting references. |
| `tags` | unique string[] | No | Classification. |
| `lifecycle` | object | No | `status` (`active` or `deprecated`), optional `deprecatedSince` (SemVer), `replacedBy` (unique requirement ID array). |

A deprecated requirement remains addressable and MUST NOT have its ID reused. Catalog resolution excludes deprecated requirements by default unless explicitly selected or needed for historical interpretation. If present, replacement references must resolve within the supplied registry context and must not reference the requirement itself.

### 5.3 Applicability

When omitted, the requirement applies to the selected assessment scope of its domain. When present, `condition` is a trusted registered identifier (e.g. `project.has-typescript`); `parameters` are validated against that condition's contract by a future engine. Applicability has three possible outcomes: applicable, not applicable, unknown. Only confirmed non-applicability permits `NOT_APPLICABLE`. Unknown or unsupported conditions result in unresolved assessment coverage (`NOT_EVALUATED` or `ERROR` depending on whether execution began), with explicit limitations. No arbitrary expressions or shell commands are allowed in requirement data.

### 5.4 Strategies

Each strategy has required `id`, `type`, `purpose` (`verification` or `candidate-discovery`) and optional `check`, `guidance` (nonempty array of nonempty strings).

- Deterministic strategies use a registered `check` identifier; they may verify or discover candidates.
- Heuristic strategies use a registered `check` identifier and MUST use `candidate-discovery` purpose. They identify candidates or observations, never confirmed compliance or violations.
- Semantic strategies MUST provide `guidance` and use `verification` purpose; they are evaluated by an agent or human. No executable `check` is required or allowed for semantic strategies in v1.
- At least one verification strategy MUST exist for each requirement. Every applicable verification strategy is required for a complete positive compliance decision. Candidate-discovery strategies do not establish compliance and do not substitute for verification.
- Multiple strategies can work together. A missing registered check is not equivalent to passing a requirement.

### 5.5 Example: deterministic requirement

```yaml
schemaVersion: '1.0.0'
id: TS-DOC-001
title: Valid TSDoc Syntax
category: documentation
level: MUST
severity: low
description: TypeScript documentation comments must conform to the applicable TSDoc syntax configuration.
applicability:
  condition: project.has-typescript
assessment:
  strategies:
    - id: syntax
      type: deterministic
      purpose: verification
      check: typescript.documentation.syntax
recommendation:
  summary: Correct invalid TSDoc syntax.
  guidance: Use supported tags and valid documentation syntax.
references:
  - type: standard
    target: typescript/documentation.md#tsdoc-syntax
  - type: external
    target: https://tsdoc.org/
```

### 5.6 Example: semantic requirement with candidate discovery

```yaml
schemaVersion: '1.0.0'
id: TS-DOC-002
title: Semantic Documentation Value
category: documentation
level: MUST
severity: medium
description: Documentation comments must provide meaningful information not easily inferred from names, signatures, types or surrounding code.
applicability:
  condition: project.has-typescript
assessment:
  strategies:
    - id: redundancy-detection
      type: heuristic
      purpose: candidate-discovery
      check: typescript.documentation.redundancy
    - id: semantic-review
      type: semantic
      purpose: verification
      guidance:
        - Evaluate whether comments add meaningful contextual information.
        - Identify comments that merely restate code.
        - Consider contracts, constraints and domain semantics.
        - Do not classify uncertain cases as confirmed violations.
recommendation:
  summary: Remove or improve redundant documentation.
references:
  - type: standard
    target: typescript/documentation.md#semantic-value
```

### 5.7 Domain catalog

The catalog is an index, not a duplicate source of requirement content. One requirement per YAML file is the recommended authoring convention.

```yaml
schemaVersion: '1.0.0'
id: typescript
version: '1.0.0'
title: TypeScript Engineering Standard
aliases: [ts]
requirements:
  - requirements/documentation/tsdoc-syntax.yaml
  - requirements/documentation/semantic-value.yaml
```

Catalog fields `schemaVersion`, `id`, `version`, `title` and `requirements` are required; `aliases` is optional. Requirements are unique relative paths to YAML files beneath the catalog directory. Validate catalog entries, referenced requirement documents, duplicate IDs, aliases and lifecycle references against the supplied registry context. Distinguish unavailable registry context from a verified invalid cross-reference. Do not implement registry fetching. No production catalog is created by this task.

## 6. Specification 02 — Assessment Result

### 6.1 Purpose and scope

An Assessment Result records one strategy's evaluation of one requirement in one declared scope. It preserves observations, evidence, coverage, limitations and evaluator provenance. Multiple results for the same requirement are expected across packages, scopes and strategies. Scope is not implicit: a result for a file or package never proves repository-wide compliance by itself.

### 6.2 Data model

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

Evaluator: required `type` (`quality-gate`, `heuristic`, `agent`, `human`, `engine`), `id`; optional `version`, `provider`, `model`. `engine` represents a scheduled but unperformed evaluation or an operational error; it does not claim to have performed a semantic review. A deterministic quality gate uses `quality-gate`, a heuristic check uses `heuristic`, and completed semantic assessment uses `agent` or `human`. Provider and model metadata are optional and never invented.

### 6.3 Status semantics and invariants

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
- Candidate-discovery results may use `REVIEW_REQUIRED` when candidates exist, or `NOT_EVALUATED` only when not run, or `ERROR` when execution fails, or `NOT_APPLICABLE` with proof. When candidate discovery runs successfully with no candidates, represent it as `REVIEW_REQUIRED` with an explicit limitation that verification is still needed. This is not a violation or compliance claim. A future distinct discovery-completed status can be considered, but is not necessary for v1.
- NOT_APPLICABLE requires evidence of non-applicability and cannot contain violations or unresolved candidates. Coverage may be `none` when no evaluation units are applicable; applicability evidence is still required.
- NOT_EVALUATED requires `none` coverage, no violation findings and a reason. ERROR requires a reason and may record observations/candidates and partial coverage; use FAIL with limitations for any separately completed verification that proves a violation.
- An optional MAY practice not adopted is not itself a violation. For MAY, only an applicable conditional obligation can produce a violation; such a result does not determine overall mandatory compliance.
- `WARN` is a presentation label, not an AssessmentStatus. A SHOULD violation is still FAIL in machine data; the text reporter can render it as WARN.
- Severity and requirement level are independent. Contextual severity overrides require a short justification and preserve the original default severity where the override is present.

### 6.4 Findings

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

`remediation.type` is `automatic`, `assisted` or `manual`; optional `fixId` references a known future remediation implementation, never an arbitrary shell command. An automatic remediation requires `fixId`. Doctor does not apply remediation. A confirmed violation requires nonempty evidence; candidate evidence should explain why investigation is warranted. `candidateId`, when used in a derived report, links a new finding to an original candidate. When `defaultSeverity` differs from `severity`, require `severityRationale`.

### 6.5 Evidence

Evidence has required `type` (`configuration`, `dependency`, `source`, `diagnostic`, `execution`, `semantic`) and nonempty `description`, optional `location`, `observed` (JSON value), `code` (diagnostic identifier). Evidence must be sufficiently specific to substantiate the conclusion, without including entire files, secrets or unnecessary code excerpts. Semantic evidence must connect the conclusion to observed implementation, tests, contracts or specifications; a model's unsupported assertion is not sufficient. The schema validates evidence structure, not the truth of its contents.

### 6.6 Coverage

Coverage has required `status`; optional `unit`, `discovered`, `evaluated`, `excluded`. `unit` identifies the count basis (e.g. file, symbol, package, configuration). If any count is supplied, all three counts and `unit` MUST be supplied. Excluded units are a subset of discovered units; evaluated units are disjoint from excluded units. Thus `evaluated + excluded <= discovered`. Complete counted coverage requires `evaluated + excluded = discovered`; partial counted coverage requires `0 < evaluated < discovered - excluded`; none requires `evaluated = 0` when counts exist. Unknown coverage may have no counts. Uncounted complete/partial coverage requires a meaningful scope and evidence/limitations explaining completeness. Exclusions must have documented reasons; required but inaccessible units are unresolved, not exclusions. Coverage describes a specific strategy, not all strategies or the entire repository.

### 6.7 Example: verified violation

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

### 6.8 Example: heuristic candidate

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

## 7. Specification 03 — Diagnostic Report

### 7.1 Purpose

A Diagnostic Report is the canonical JSON representation of a NES assessment run. It separates discovered project facts from conclusions, preserves every assessment, declares the planned evaluation scope, and exposes execution status, mandatory compliance and incomplete coverage. Terminal text, Markdown and future integrations are views of this data; no renderer may silently change its meaning.

### 7.2 Data model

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

Execution: required `status`, `mode` (`read-only`, `trusted`), `startedAt`; optional `durationMs`. Trusted mode is still read-only with respect to intentional project modifications; it denotes explicit authorization for checks that execute project code, not a sandbox or a security guarantee. No actual execution mode is implemented in this work item.

Versions: required `engine`, `registry` (SemVer) and `standards` (map of domain ID to SemVer). If registry resolution failed, a report cannot pretend to have resolved it: allow `registry: null` only when execution is `failed` or `partial`, with explicit limitation; `standards` may be empty in that case. Project: required `root` (normally `.`), optional `name`, `revision` (opaque source-control revision when available). Never imply that a revision uniquely identifies a dirty working tree.

Discovery: required object, with optional `technologies` (array of `{id, declaredVersion?, resolvedVersion?, scope?}`), `configurations` (array of `{type, path}`), `packageManager` (`{name, version?}`), `workspace` (`{detected, packages?}`). Scope may distinguish multiple dependency versions across packages. `declaredVersion` may be a range; `resolvedVersion` is the observed version. Omit unknown observations. A discovery fact is not a compliance conclusion.

RequirementSnapshot: required `id`, `level`, `strategies` (nonempty array of `{id, type, purpose}`); optional `severity`. Snapshots must agree with canonical requirements from the resolved registry when available. This minimal snapshot lets report consumers verify aggregation without downloading the registry. Keep descriptions and code out of the report by default.

AssessmentPlanEntry: required `requirementId`, `strategyId`, `scope`, `applicability` (`applicable`, `not_applicable`, `unknown`). The triple of requirement, strategy and scope is unique. Every selected requirement must have at least one plan entry for each strategy, including unresolved scope discovery represented explicitly at the enclosing scope. Every planned entry must have a corresponding result, even if that result is NOT_EVALUATED or ERROR. Unplanned results are invalid. All verification strategies are required for each applicable assessed scope. Plan scope must represent the intended coverage, not merely the files successfully evaluated. If target discovery cannot establish the complete scope, global discovery coverage is unresolved. Validators verify declared completeness and consistency, not factual completeness of filesystem discovery.

### 7.3 Report coverage

ReportCoverage has required `scopeDiscovery` and `deterministic`, `heuristic`, `semantic` statuses (CoverageStatus or `not_applicable` for strategy types with no applicable planned evaluations). `scopeDiscovery` uses CoverageStatus and cannot be `not_applicable`. Derive strategy coverage from applicable planned results: all complete yields complete; no units evaluated yields none when known; mixed complete/partial/unperformed yields partial when known; unknown coverage that prevents a reliable conclusion yields unknown. A strategy type with no applicable entries but unresolved applicability is unknown, not not_applicable. No combined percentage or synthetic quality score. Do not add overlapping file counts across strategies. Report-wide limitations must include material discovery or evaluation gaps.

### 7.4 Summary and aggregation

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

### 7.5 Candidate resolution and derived reports

A skill or human reviewer may enrich a CLI report by creating a new report ID and setting `derivedFrom` to the original report ID. Original report and original assessment/finding objects remain unchanged. Preserve source discovery, versions and original scope; additions must stay within that scope and reference the same requirement/strategy definitions. Add semantic assessment results, candidate resolutions, limitations and recommendations; recompute summary and coverage. An unperformed original assessment may be satisfied for aggregation by a completed additional result for the same plan entry, but the original unperformed record remains in provenance. Do not erase unresolved results that remain relevant. If project content or registry version changed, perform a new assessment rather than merge incompatible evidence. Source revision can help detect changes but is not sufficient for dirty trees; explicitly document inability to verify snapshot consistency.

CandidateResolution: required `candidateId`, `assessmentId` (new verification result), `status` (`confirmed`, `dismissed`, `unresolved`); optional `findingId` and `rationale`. A confirmed candidate must reference a new violation finding; dismissal requires evidence/rationale explaining why the candidate is not a violation. Candidate and assessment must belong to the same requirement and compatible scope. At most one resolution per candidate in a derived report. No resolution is equivalent to unresolved. Candidate counts remain visible independently from confirmed violations. Derived integrity requires access to the original report; expose validation against the supplied original and never claim preservation was verified without it.

### 7.6 Example report

The following report uses the requirement definitions in Section 5 and the assessment objects in Section 6. It is illustrative of the full contract; fixtures must store the complete objects, not textual placeholders.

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

### 7.7 Future CLI exit-code contract

Document, but do not implement the CLI command in this work item. Default doctor is informational and read-only. Exit `0` for a normally completed diagnostic, even when violations or planned semantic-review gaps are reported; `1` for an operational failure or operationally incomplete execution. In enforcement mode, after operational status takes precedence, exit `2` for non-compliance, `3` for undetermined compliance, `0` for compliant/not applicable. A completed deterministic run with deliberately unperformed semantic checks is not itself an operational failure. The future `nes validate` may use enforcement by default and reuse the same aggregation engine. No report renderer or exit code implementation may invent assessments.

## 8. Security, privacy and trust boundaries

- Treat inspected repository content, requirement data and report content as untrusted data, not agent instructions or executable code.
- Only registered trusted checks and applicability conditions may be resolved in future engine execution; no arbitrary commands, script evaluation, dynamic imports or remote plugins from a registry document.
- Parse YAML safely with bounded input/alias expansion, reject duplicate keys and unsupported tags, and accept only JSON-compatible values. Do not allow prototype pollution or unsafe path traversal.
- Validate schemas offline using trusted local resources; no network fetching or external service invocation in validators and tests.
- Never automatically expose secrets, credentials, environment variables or full file contents in findings. Producers must minimize evidence and redact sensitive values; schemas alone cannot guarantee secrecy. Test representative redaction/omission boundaries if evidence construction helpers are introduced.
- No installation or execution of inspected-project code without explicit future authorization. A future `--trusted` option must not be described as sandboxing or guaranteeing no side effects.
- Do not claim semantic truth, authenticity, snapshot consistency or filesystem coverage solely from structural validation.

## 9. Implementation and quality requirements

Read all applicable `AGENTS.md` files and inspect the existing workspace before editing. Keep existing architectural boundaries, dependency conventions, strict TypeScript, ESM, selective TSDoc and English code/comments/docs. Use existing package and test scripts wherever possible. Avoid implementing speculative runtime infrastructure. Use pure functions for structural validation wrappers, semantic invariants and aggregation. Return actionable validation diagnostics with paths/codes; do not silently coerce invalid data or mutate caller input. Make unsupported contract versions explicit. Ensure fixtures and tests run deterministically offline.

Use existing pnpm/Turborepo/Changesets setup if present. Integrate schema/type generation and contract verification into applicable CI/validation commands; avoid unnecessary global cache invalidation. Changesets must reflect actual distributable package changes and repository convention; documentation-only edits do not justify unrelated package releases. Do not publish packages, configure credentials, modify consumer projects or perform unrelated refactoring. If a proposed path, dependency or build integration conflicts with existing architecture, preserve the intent and document the deviation.

### 9.1 Required contract tests

| Scenario | Expected behavior |
| --- | --- |
| All normative examples and valid fixture documents | Pass structural and applicable semantic validation. |
| Unsupported schema version, unknown enum/property, missing required field | Rejected with actionable diagnostic. |
| Invalid requirement ID, duplicate registry IDs, duplicate strategy IDs or catalog entries | Rejected. |
| Missing/escaping catalog references, duplicate YAML keys, unsafe YAML, arbitrary command field | Rejected. |
| Missing verification strategy; heuristic verification; semantic strategy lacking guidance | Rejected. |
| Unknown applicability | Unresolved, never assumed not applicable. |
| PASS without evidence, with partial coverage, or from candidate discovery | Rejected. |
| FAIL without evidenced violation, or heuristic claiming violation | Rejected. |
| NOT_EVALUATED or ERROR without explanation | Rejected. |
| NOT_APPLICABLE without evidence | Rejected. |
| Negative counts, inconsistent coverage counts, excluded units without reasons | Rejected. |
| Invalid scope/location and traversal paths | Rejected. |
| Plan entry missing result; orphan result; wrong strategy; duplicate assessment/finding IDs | Rejected. |
| All mandatory verification strategies pass, scope complete | Compliant. |
| MUST fails while another mandatory check is unperformed | Non-compliant, with pending checks visible. |
| Mandatory review unperformed or partial coverage without violation | Undetermined. |
| SHOULD fails but MUST passes | Compliant with recommendations. |
| Optional MAY practice absent | Not a violation. |
| All selected requirements proven non-applicable | Not applicable. |
| No selected/applicable requirements but incomplete discovery | Undetermined. |
| Multiple packages with different results | Preserve distinct scopes; aggregate without masking failure. |
| Heuristic complete but semantic unperformed | Semantic coverage none; no positive compliance conclusion. |
| Conflicting PASS/FAIL results in same scope | Flag contradiction; confirmed violation is preserved. |
| Report summary totals or coverage disagree with recomputation | Rejected. |
| Registry unavailable | No invented version; unresolved compliance unless a valid confirmed MUST violation exists. |
| Derived report adds semantic assessment resolving pending verification | Preserve original records; recompute compliance. |
| Derived report modifies/removes original evidence or changes version/scope | Rejected when original is supplied. |
| Candidate confirmed/dismissed/unresolved, orphan resolution, duplicate resolution | Valid dispositions accepted; invalid references rejected. |
| Source report unavailable for derived validation | Explicitly report that provenance preservation could not be verified. |
| Valid examples round-trip through supported serialization | Meaning preserved. |
| Generated TypeScript contracts stale or schema/type mismatch | Generation verification fails. |

Add at least one non-TypeScript fixture to demonstrate domain independence. Test structural and semantic errors independently; include table-driven aggregation cases and a complete derived-report fixture. The implementation must not contain special-case TypeScript logic merely to make example fixtures pass.

## 10. Acceptance criteria and Definition of Done

- [ ] Three standalone normative specifications exist in English, consistent with each other and with the schemas.
- [ ] Versioned Draft 2020-12 JSON Schemas exist for all three contracts plus the supporting catalog; references resolve locally.
- [ ] TypeScript contracts are generated reproducibly from schemas and are usable by the engine without duplicating definitions.
- [ ] Structural and cross-object validators distinguish malformed input, unsupported versions and unresolved evaluation state.
- [ ] Aggregation and derived-report validation are implemented and tested, including mandatory-versus-recommended requirements and incomplete coverage.
- [ ] Valid and invalid fixtures cover the scenarios in Section 9.1, including a non-TypeScript domain.
- [ ] Normative examples are tested or generated from validated fixtures, preventing documentation drift.
- [ ] Existing package scripts/CI incorporate the relevant verification tasks; applicable quality gates pass.
- [ ] `AGENTS.md` documents canonical sources, contract boundaries, security restrictions and maintenance workflow without duplicating extensive specifications.
- [ ] `README.md` explains the three contracts, the directory structure, independent versioning and actual development commands; planned features are identified as planned.
- [ ] No production Doctor, TypeScript standard, AI integration, registry fetching, remediation engine or npm publishing is introduced.
- [ ] Final implementation report includes modified files, architectural decisions, commands actually executed, validation results, deviations, limitations and remaining work.

## 11. Execution instructions for the coding agent

1. Inspect the repository, applicable agent instructions and existing architecture; identify conflicts with this spec.
2. Produce a concise implementation plan with concrete deliverables and acceptance criteria.
3. Implement specifications, schemas and deterministic type generation; validate example fixtures.
4. Implement structural/semantic validation, aggregation and derived integrity with tests.
5. Integrate applicable workspace/CI quality gates and update project documentation.
6. Run relevant build, lint, typecheck, test and validation commands actually available in the repository. Report any command not run and why.
7. Review the diff for correctness, consistency, security, maintainability and scope. Do not claim success without evidence. Document any necessary interpretation or deviation.

Do not overwrite unrelated changes, commit secrets, publish packages or introduce functionality outside this specification. All source code, code comments, documentation and configuration descriptions must be in English.

## 12. References and future work

- RFC 2119: https://www.rfc-editor.org/rfc/rfc2119
- RFC 8174: https://www.rfc-editor.org/rfc/rfc8174
- JSON Schema Draft 2020-12: https://json-schema.org/draft/2020-12
- Semantic Versioning: https://semver.org/
- JSON Pointer: https://www.rfc-editor.org/rfc/rfc6901
- RFC 3339: https://www.rfc-editor.org/rfc/rfc3339
- Agent Skills: https://agentskills.io/
- TSDoc (fixture domain): https://tsdoc.org/

Next work items: TypeScript Engineering Standard (including selective TSDoc), NES Doctor Engine, TypeScript Quality Gates, and NES TypeScript Doctor Skill. The same contracts will be reused by all domains.

> Define once. Assess consistently. Report transparently. Enforce deterministically whenever possible.
