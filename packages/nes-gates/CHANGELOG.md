# @nardini/nes-gates

## 0.1.0

### Minor Changes

- 61b831a: Initial release: trusted checks for every domain, one subpath export per domain.
  `@nardini/nes-gates/typescript` provides the checks for every deterministic and
  heuristic strategy of the TypeScript standard and the `project.has-typescript`
  condition. Checks read project files as data with pinned TypeScript 5.9.3,
  `@microsoft/tsdoc` 0.17.1 and `@microsoft/tsdoc-config` 0.18.3; they never
  execute project code, never read outside the project and leave unresolvable
  configurations unresolved.

### Patch Changes

- Updated dependencies [0e75d1b]
- Updated dependencies [8a510c0]
  - @nardini/nes-core@0.3.0
