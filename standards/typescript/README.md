# TypeScript Engineering Standard

- **Domain:** `typescript` (alias `ts`)
- **Version:** 1.0.0
- **Catalog:** [`catalog.yaml`](catalog.yaml)
- **Categories:** `documentation`, `compiler`, `modules`, `linting`

This standard defines engineering expectations for TypeScript projects: useful
TSDoc documentation, strict compiler configuration, predictable modules and
consistent linting. Each requirement is a YAML file under `requirements/`;
those files are the canonical statements, levels, strategies and guidance. This
document explains their rationale, scope, examples and exceptions.

## Scope and applicability

Every requirement applies when the assessed project contains TypeScript: a
`tsconfig.json` or a `.ts`, `.tsx`, `.mts` or `.cts` source file
(`project.has-typescript`). Otherwise the requirements are not applicable.

**Documentation requirements** assess source files and exclude, with a recorded
reason:

- declaration files (`.d.ts`, `.d.mts`, `.d.cts`);
- tests: files under a `test`, `tests`, `__tests__` or `__mocks__` directory, and
  files named `*.test.*` or `*.spec.*`;
- generated files, marked by `@generated` or "Do not edit" in their first lines;
- build outputs: the `outDir` of any discovered `tsconfig.json`.

**Compiler and module requirements** assess every `tsconfig.json` outside
dependencies and tests, using the effective options after `extends`.

**Linting requirements** assess the ESLint configuration and the manifest at
the project root. Configuration files written as code are analyzed as text and
never executed; when a static reading is inconclusive, the result requires
review instead of reporting a violation.

## Documentation philosophy

Documentation exists to transfer knowledge the code cannot express. This
standard sets **no documentation coverage target**: an undocumented declaration
is not a violation by itself. Instead, it requires that comments be
syntactically valid and consistent with the code, and recommends that they add
meaning: non-obvious contracts, intent and constraints, never a restatement of
names and types.

Deterministic checks (syntax, parameter tags, deprecation guidance) are decided
by the CLI. Semantic value (TS-DOC-004 to TS-DOC-006) requires judgment: the CLI
finds candidates with heuristics, and a human or an agent verifies them through
the `nes-doctor-typescript` skill. Heuristic candidates are never violations on
their own.

## Documentation

### TS-DOC-001: Valid TSDoc syntax

**MUST** · deterministic

Tools such as API Extractor, TypeDoc and editors interpret TSDoc. Malformed
comments render incorrectly, lose information or break documentation builds.

```ts
// Non-compliant: unsupported tag and unclosed inline tag.
/**
 * Loads a user. See {@link UserStore
 * @return The user.
 */

// Compliant.
/**
 * Loads a user. See {@link UserStore}.
 * @returns The user, or `undefined` when no user has the identifier.
 */
```

Projects may declare custom tags in `tsdoc.json` at the project root; declared
tags are valid. A `@deprecated` tag without a message is assessed by TS-DOC-003,
not by this requirement.

### TS-DOC-002: Parameter tags match declarations

**MUST** · deterministic

A `@param` or `@typeParam` that names a parameter that does not exist is stale
documentation, usually left behind by a rename. It actively misleads readers.

```ts
// Non-compliant: the parameter was renamed to `id`.
/** @param userId - Identifier of the user to load. */
export function loadUser(id: string): User { /* ... */ }
```

Documenting only some parameters is allowed. Destructured parameters have no
name to match; tags on them are not reported.

### TS-DOC-003: Deprecations explain the alternative or reason

**SHOULD** · deterministic

A bare `@deprecated` tells callers to stop using an API without telling them
what to do instead.

```ts
// Compliant.
/** @deprecated Use {@link loadUser} instead; this variant ignores caching. */
```

### TS-DOC-004: No redundant documentation

**SHOULD** · heuristic candidates, semantic verification

Comments that repeat the name or the types cost reading time and drift out of
date without adding knowledge.

```ts
// Redundant.
/** Gets the user name. */
getUserName(): string

// Adds meaning.
/** Display name; falls back to the e-mail address when no name is set. */
getUserName(): string
```

Candidates are comments whose summary contains only words of the symbol name
and common filler words.

### TS-DOC-005: Non-obvious contracts are documented

**SHOULD** · heuristic candidates, semantic verification

Callers depend on behavior that signatures cannot express: thrown errors, side
effects, units, ordering and invariants. Undocumented contracts are discovered
in production.

```ts
/**
 * Charges the card and records the payment.
 * @throws PaymentDeclinedError when the issuer declines the charge.
 * @remarks Not idempotent: retrying after a timeout may charge twice.
 */
export async function charge(order: Order): Promise<Receipt> { /* ... */ }
```

Candidates are exported functions and methods that throw without documenting
`@throws`.

### TS-DOC-006: Comments explain intent, not implementation

**SHOULD** · semantic verification

Narrating comments (`// increment i`) repeat the code. Comments that explain a
reason, constraint or trade-off preserve knowledge that the code cannot carry.

## Compiler

### TS-CMP-001: Strict type checking is enabled

**MUST** · deterministic

`strict` enables the checks that make TypeScript types trustworthy, such as
`strictNullChecks` and `noImplicitAny`. Disabling them hides whole classes of
runtime errors. Adopting `strict` in an existing project may require fixes; the
standard has no partial-strict exception.

### TS-CMP-002: Indexed access includes undefined

**SHOULD** · deterministic

Without `noUncheckedIndexedAccess`, `array[i]` and `record[key]` are typed as
always present, which hides out-of-range and missing-key errors.

### TS-CMP-003: Optional properties are exact

**SHOULD** · deterministic

`exactOptionalPropertyTypes` distinguishes `{}` from `{ value: undefined }`,
which matters for serialization, `in` checks and `Object.hasOwn`.

### TS-CMP-004: Additional safety checks are enabled

**SHOULD** · deterministic

`noImplicitOverride` keeps class hierarchies explicit,
`noFallthroughCasesInSwitch` prevents accidental fallthrough, and
`noImplicitReturns` ensures every code path returns deliberately.

## Modules

### TS-MOD-001: Module resolution matches the runtime

**SHOULD** · deterministic

Resolution settings that do not match the runtime compile code that fails to
load. Configurations next to a bundler configuration (Vite, webpack, Rollup,
esbuild, Next.js, Parcel) should use `moduleResolution: "Bundler"`; others are
treated as run by Node.js and should use `module` and `moduleResolution`
`NodeNext` (or `Node16`).

### TS-MOD-002: Type-only imports are explicit

**SHOULD** · deterministic

`verbatimModuleSyntax` makes the emitted imports exactly the written ones, so
side-effect imports are never dropped and type imports never reach runtime.

### TS-MOD-003: Files compile in isolation

**SHOULD** · deterministic

Tools such as esbuild, swc and Vite transpile files one at a time.
`isolatedModules` reports code they cannot handle. `verbatimModuleSyntax`
implies it and also satisfies this requirement.

## Linting

### TS-LNT-001: ESLint uses typescript-eslint

**SHOULD** · deterministic

typescript-eslint's shared configurations catch errors the compiler allows. The
check expects an `eslint.config.*` file at the project root that uses one of
them and a `typescript-eslint` (or `@typescript-eslint/eslint-plugin`)
dependency in the manifest.

### TS-LNT-002: The TSDoc lint rule reports errors

**SHOULD** · deterministic

The NES check (TS-DOC-001) runs on demand; `tsdoc/syntax` reports the same
problems in editors and in every lint run.

### TS-LNT-003: Lint fails on warnings

**SHOULD** · deterministic

Warnings that never fail a build accumulate until they are ignored. The `lint`
script should pass `--max-warnings 0` (or `--max-warnings=0`).

### TS-LNT-004: A lint script exists

**SHOULD** · deterministic

A `lint` script in `package.json` gives people and CI one way to lint.

## Compliance

`nes doctor typescript` reports every requirement; `nes doctor typescript --check`
enforces the MUST requirements (TS-DOC-001, TS-DOC-002 and TS-CMP-001).
SHOULD requirements appear as recommendations. Semantic requirements remain
unresolved until a human or an agent reviews them; because they are SHOULD,
they never block mandatory compliance.

Exceptions require a documented scope, justification, owner and review date.
Exception handling is not automated yet.

## Adoption tooling

`nes plan typescript` proposes selected configuration and tooling changes using
the same assessment engine. `tooling.json` supplies exact default versions for
missing development dependencies; existing dependency versions are preserved and
their compatibility remains a review item. This metadata does not change any
requirement or applicability rule. Planning never installs dependencies or
executes project code, and omitting a requirement does not waive it.
