# TypeScript Agent Rules

Concise constraints for agents that write or change TypeScript. Each rule
references the canonical requirements of the
[TypeScript Engineering Standard](https://github.com/brunonardini/nardini-engineering-standards/blob/main/standards/typescript/README.md).

**Applies when** the project contains a `tsconfig.json` or TypeScript sources.

## Rules

1. **Valid TSDoc** (TS-DOC-001, TS-DOC-002). Write documentation comments in
   valid TSDoc. Keep every `@param` and `@typeParam` name equal to an existing
   parameter; update or remove tags when renaming parameters.
2. **Deprecation guidance** (TS-DOC-003). Every `@deprecated` states the
   replacement or the reason.
3. **Document value, not coverage** (TS-DOC-004, TS-DOC-005, TS-DOC-006). Do not
   add comments that restate names or types. Document thrown errors, side
   effects, units, invariants and intent that the code cannot express.
4. **Keep strict compiler settings** (TS-CMP-001 to TS-CMP-004). Never disable
   `strict` or the enabled safety options to make code compile; fix the code.
5. **Keep module settings coherent** (TS-MOD-001 to TS-MOD-003). Use
   `import type` for type-only imports and keep `module`/`moduleResolution`
   aligned with the runtime.
6. **Keep lint clean** (TS-LNT-001 to TS-LNT-004). Do not disable lint rules or
   raise `--max-warnings` to pass a check.

## Completion evidence

Before reporting TypeScript work as done, run `nes doctor typescript` when the
NES CLI is available and report its result. Report any MUST violation you
introduced or could not fix. Never claim a check passed without running it.
