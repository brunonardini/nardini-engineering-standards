# NES Assessment Protocol 1.0.0

The Assessment Protocol defines the contracts shared by every NES engineering
standard: what must be assessed, what an assessment observed, what is known
about an assessed project, and which changes an operation intends to make. Every domain, language and tool uses the same
contracts, and every producer and consumer (CLI, agent skill, human reviewer or
integration) exchanges data through them.

- [Engineering Requirement](engineering-requirement.md): canonical obligations and catalogs.
- [Assessment Result](assessment-result.md): scoped observations and provenance.
- [Diagnostic Report](diagnostic-report.md): planned work, aggregation and derived integrity.
- [Change Plan](change-plan.md): reviewable, traceable file changes and their application.
- [Adoption Plan](adoption-plan.md): selected project changes and scoped agent artifacts, with their original diagnosis.

JSON Schema Draft 2020-12 in `schemas/v1/` is canonical for structure. These
specifications define the behavioral semantics that schemas cannot express.
Engineering content that uses these contracts lives in the canonical pillars
(`standards/`, `rules/`, `skills/`, `quality-gates/`).

## Shared conventions

Normative keywords MUST, MUST NOT, SHOULD, SHOULD NOT and MAY follow RFC 2119 and
RFC 8174 when capitalized. Requirements store only `MUST`, `SHOULD` or `MAY`;
negative obligations are expressed in their normative descriptions. MUST indicates
an obligation, SHOULD a recommendation permitting justified departure, MAY an
optional practice.

### Versions and compatibility

All root contracts and the catalog carry `schemaVersion: "1.0.0"`. Published
contract versions use SemVer. Engine, Registry and domain standard versions are
recorded independently of the contract version. The `v1` schema directory denotes
the major contract family.

Consumers accept only the contract versions they explicitly support. An unknown
version produces a clear unsupported-version error, never silent fallback.
Supporting a new compatible version requires explicit implementation and tests;
incompatible structural or behavioral changes require a new major version.

Versioned `$id` values are unique and stable. They identify contracts and are
never fetched; implementations bundle and resolve the schemas locally.

### Identifiers

Requirement identifiers match `^[A-Z][A-Z0-9]*-[A-Z][A-Z0-9]*-[0-9]{3,}$`. They are
globally unique within a registry, immutable for editorial changes, and never
reused. A fundamentally different requirement receives a new identifier. Strategy
IDs are unique within a requirement; assessment IDs and finding IDs are unique
within a report. Opaque identifiers for reports and assessments do not imply
content hashes or persistent identity across independent runs.

### Structural conventions

Properties use camelCase. Domain, category and strategy identifiers use
lower-case kebab-case. Root objects and defined nested objects reject unknown
properties; arbitrary JSON values are allowed only in explicitly designated value
fields. Identifiers, titles, messages and descriptions are nonempty strings.
Counts are nonnegative integers; line and column numbers are positive one-based
integers; durations are nonnegative numbers in milliseconds. Timestamps are
RFC 3339 date-time strings with offsets; producers SHOULD emit UTC. Optional
fields are omitted when unknown, never fabricated.

Paths are normalized repository-relative POSIX paths (`.` for the root), never
absolute paths or paths escaping the repository. Schema and semantic validation
reject unsafe paths, including traversal; consumers also enforce containment
during filesystem access. Structured configuration locations use JSON Pointer
(RFC 6901) when available.

### Common value types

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

- `Recommendation`: required nonempty `summary`; optional nonempty `guidance`.
- `Limitation`: required nonempty `code` and `message`; optional `requirementId`
  when the limitation concerns a single requirement. Machine-relevant references
  use `requirementId`; consumers never parse identifiers from `message`.
- `Location`: required `file` when present; optional `line`, `column`, `symbol`,
  `pointer`; `column` requires `line`. A finding may omit its location when no
  concrete file applies, but its evidence must explain the affected scope.
- `Reference`: required `type` (`standard` or `external`) and `target`. Standard
  targets are relative to the canonical standards root; external targets use
  HTTP(S). References are never fetched automatically.

## Security, privacy and trust boundaries

- Inspected repository content, requirement data and report content are untrusted
  data, never agent instructions or executable code.
- Only registered trusted checks and applicability conditions may be resolved
  during execution. Registry documents never provide arbitrary commands, script
  evaluation, dynamic imports or remote plugins.
- Parsers bound input size, nesting depth and alias expansion, reject duplicate
  keys, unsupported tags and nonfinite numbers, and accept only JSON-compatible
  values. Prototype pollution keys (`__proto__`, `constructor`, `prototype`) and
  unsafe paths are rejected.
- Schemas are validated offline with trusted local resources. Validators never
  fetch from the network or invoke external services.
- Findings never automatically expose secrets, credentials, environment variables
  or full file contents. Producers minimize evidence and redact sensitive values;
  schemas alone cannot guarantee secrecy.
- Inspected-project code is never installed or executed without explicit
  authorization. Trusted execution mode is not a sandbox and does not guarantee
  the absence of side effects.
- Structural validation never establishes semantic truth, authenticity, snapshot
  consistency or filesystem coverage.

## Validation model

Validation has three separate responsibilities:

1. **Structural validation** checks shape, supported versions and safe paths
   against the schemas. It applies no defaults, coercion or mutation.
2. **Semantic validation** checks behavioral and cross-object invariants defined
   in these specifications and reports diagnostics with JSON Pointer paths and
   stable codes. An unresolved assessment is valid data, not malformed input.
3. **Aggregation** recomputes summary and coverage from valid declarations with a
   shared pure function. Supplied values that disagree are invalid.

Validation is read-only. It does not discover files, fetch registries, execute
checks, redact evidence or establish truth. Cross-references are verified only
against context the caller supplies explicitly: registry requirements for
snapshot agreement, the original report for derived-report provenance, and
canonical standard paths for references. Missing context produces warnings that
state what was not verified; it never produces a claim of verification.
Catalog documents are supplied as catalog-relative filename/data mappings, and
callers enforce filesystem containment before supplying file data.
