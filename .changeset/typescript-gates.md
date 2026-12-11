---
"@nardini/nes-gates-typescript": minor
---

Initial release: trusted checks for every deterministic and heuristic strategy of
the TypeScript standard and the `project.has-typescript` condition. Checks read
project files as data with pinned TypeScript 5.9.3, `@microsoft/tsdoc` 0.17.1 and
`@microsoft/tsdoc-config` 0.18.3; they never execute project code, never read
outside the project and leave unresolvable configurations unresolved.
