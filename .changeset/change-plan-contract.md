---
"@nardini/nes-core": minor
---

Add the Change Plan 1.0.0 contract: a bundled schema, generated `ChangePlan`
types, `validateChangePlan` (operation, hash, size, path-collision and
traceability rules, plus requirement, source-report, precondition and
line-ending checks against supplied context), and `diffChangePlan`, which
derives deterministic unified diffs for review. No plan is produced or applied
by the engine yet.
