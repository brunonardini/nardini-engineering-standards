---
"@nardini/nes-core": minor
---

Add version 1.0.0 assessment protocol contracts, bundled offline schemas, bounded
YAML and JSON parsing (`parseContractYaml`, `parseContractJson`), structural and
semantic validators, catalog validation (`validateCatalogs`), pure report
aggregation, and derived-report integrity checks. Aggregation and report
validation use indexed lookups and scale to tens of thousands of scopes. Schemas
are compiled on first validation, so importing the engine performs no file
access. `validateAssessment` requires the canonical requirement, `selectRequirements`
reports unknown IDs as diagnostics, and contradiction acknowledgements use the
structured `Limitation.requirementId`. Published builds start from a clean
`dist/`, ship no source maps, and support Node.js 24 or later. Engine package and
protocol versions remain independent. No consumer Doctor command or Registry
dependency is added.
