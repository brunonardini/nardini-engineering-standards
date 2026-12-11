---
"@nardini/nes-core": minor
---

Add the doctor engine: `scanProject` (read-only snapshots that honor `.gitignore`
and never follow symbolic links), `loadRegistry` with SHA-256 verification,
`resolveDomain`, `findRequirements`, and `runDoctor`, which selects
requirements, evaluates registered conditions and checks, records semantic work
as pending, rejects invalid gate results, and returns a validated Diagnostic
Report. The engine evaluator may now record condition-based `NOT_APPLICABLE`
results. Adds `UsageError` and `RegistryError`.
