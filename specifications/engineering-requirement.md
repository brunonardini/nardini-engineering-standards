# Engineering Requirement

Version: **1.0.0**. Normative keywords, shared types, security restrictions and
version policy are defined in [the protocol conventions](README.md).


## 1. Purpose

An Engineering Requirement is the smallest identifiable normative engineering obligation or recommendation. It defines expected behavior, applicability and evaluation strategies, without embedding executable check logic. YAML is the authoring format; parse to JSON-compatible data before validation. Each requirement is authored once; supporting Markdown explains rationale and examples, rules derive concise instructions, skills orchestrate evaluation and quality gates implement trusted checks. Avoid duplicating independently maintained normative lists.

## 2. Data model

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

## 3. Applicability

When omitted, the requirement applies to the selected assessment scope of its domain. When present, `condition` is a trusted registered identifier (e.g. `project.has-typescript`); `parameters` are validated against that condition's contract by the engine that resolves the condition. Applicability has three possible outcomes: applicable, not applicable, unknown. Only confirmed non-applicability permits `NOT_APPLICABLE`. Unknown or unsupported conditions result in unresolved assessment coverage (`NOT_EVALUATED` or `ERROR` depending on whether execution began), with explicit limitations. No arbitrary expressions or shell commands are allowed in requirement data.

## 4. Strategies

Each strategy has required `id`, `type`, `purpose` (`verification` or `candidate-discovery`) and optional `check`, `guidance` (nonempty array of nonempty strings).

- Deterministic strategies use a registered `check` identifier; they may verify or discover candidates.
- Heuristic strategies use a registered `check` identifier and MUST use `candidate-discovery` purpose. They identify candidates or observations, never confirmed compliance or violations.
- Semantic strategies MUST provide `guidance` and use `verification` purpose; they are evaluated by an agent or human. No executable `check` is required or allowed for semantic strategies in v1.
- At least one verification strategy MUST exist for each requirement. Every applicable verification strategy is required for a complete positive compliance decision. Candidate-discovery strategies do not establish compliance and do not substitute for verification.
- Multiple strategies can work together. A missing registered check is not equivalent to passing a requirement.

## 5. Example: deterministic requirement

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

## 6. Example: semantic requirement with candidate discovery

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

## 7. Domain catalog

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

Catalog fields `schemaVersion`, `id`, `version`, `title` and `requirements` are required; `aliases` is optional. Requirements are unique relative paths to YAML files beneath the catalog directory. Validate catalog entries, referenced requirement documents, duplicate IDs, aliases and lifecycle references against the supplied registry context. Distinguish unavailable registry context from a verified invalid cross-reference. Registry content is supplied to validation; validation never fetches it.

