# NES Change Plan v1

- **Work item:** 004 — Change Plan v1
- **Status:** Implemented (contract, validator and display diff)
- **Depends on:** Assessment Protocol 1.0.0 (`specifications/`)
- **Language:** English

This is a disposable development work item. Version it with its implementation
and delete it when the work is complete. Durable outcomes belong in
`specifications/`, `schemas/`, `README.md`, `AGENTS.md` or code.

## 1. Context

`nes install` and `nes fix` change assessed projects. Before writing, they
compute a **change plan** that people and agents can review. The plan must
make every write traceable to a requirement, safe to apply, and
indistinguishable in its result from the same change made by hand.

The consumer command design decided that the plan is a versioned contract: a
fourth specification beside the Assessment Protocol, with a Draft 2020-12
schema, emitted by `--dry-run --format json` and validated by `nes-core`.

## 2. Decisions

Each decision below was confirmed by the repository owner.

| ID | Topic | Decision |
| --- | --- | --- |
| C1 | Representation | Each change carries the complete final content of the file. Applying a change writes that content; the diff shown to users is derived from it. |
| C2 | Concurrency | Each change records the SHA-256 of the file before the change, or that the file does not exist. If any precondition fails at application time, nothing is written and the command exits `1`. |
| C3 | Application | `nes apply <plan.json>` applies a saved plan exactly as reviewed, after structural, semantic and precondition validation. It has the same protections as `install` and `fix`: confirmation, `--yes`, `--dry-run`, clean Git working tree, and `--force`. |
| C4 | Operations | `create`, `modify` and `delete`. Deletions are highlighted in previews and always require the prior hash. |
| C5 | Dependencies | Editing a dependency manifest is an ordinary file change. The plan lists `instructions`: actions for the user, such as running `pnpm install`. NES never executes them. |
| C6 | Traceability | Each change lists its reasons: `requirementId`, plus `fixId` and `findingId` for fixes. The plan records the domain, the engine, Registry and standard versions, and, for fixes, the source Diagnostic Report ID. |
| C7 | Content | Only UTF-8 text files are supported. Binary content is rejected. Plans enforce size limits per file and per plan. |
| C8 | Atomicity | Application verifies every change before writing. If a write fails, files already changed are restored from their previous content, kept in memory. Nothing is written outside the project. |
| C9 | Tracking | This work item tracks the contract; work item 003 keeps tracking the consumer commands. |
| C10 | File modes | Plans define no file modes in v1. `create` uses the platform's default permissions, and `modify` preserves the existing mode. Standards rely on commands run through the package manager (for example, `package.json` scripts), which need no executable bit. A compatible later version may add modes. |
| C11 | Line endings | Normative rule: `modify` keeps the current file's line-ending style (LF or CRLF) and the presence or absence of a final newline. `create` follows the project's declared convention (`.editorconfig` or `.gitattributes`), otherwise its predominant style, otherwise LF. When current file contents are supplied, the validator reports a `modify` that changes the style. |

## 3. Proposed data model

Field names and limits below are proposals that the specification work may
refine without changing the decisions.

| Property | Type | Required | Meaning |
| --- | --- | --- | --- |
| `schemaVersion` | SemVer | Yes | Contract version, `1.0.0`. |
| `id` | string | Yes | Opaque plan identifier. |
| `kind` | `install` \| `fix` | Yes | Producing operation. |
| `domain` | identifier | Yes | Canonical domain ID (C6). |
| `versions` | object | Yes | `engine`, `registry`, `standards`, as in the Diagnostic Report (C6). |
| `source` | object | For `fix` | `reportId` of the Diagnostic Report the fixes come from (C6). |
| `changes` | Change[] | Yes | May be empty: an empty plan means the project already conforms. |
| `instructions` | Instruction[] | Yes | May be empty (C5). |
| `limitations` | Limitation[] | No | Requirements that could not be planned, with reasons. |

**Change**

| Property | Type | Required | Meaning |
| --- | --- | --- | --- |
| `path` | Path | Yes | Normalized repository-relative POSIX path, unique within the plan. |
| `operation` | `create` \| `modify` \| `delete` | Yes | C4. |
| `before` | `{ sha256 }` \| `null` | Yes | Prior file hash; `null` only for `create` (C2). |
| `content` | string | For `create` and `modify` | Complete final UTF-8 content (C1, C7). |
| `after` | `{ sha256 }` | For `create` and `modify` | Hash of `content`, so the content's integrity is verifiable. |
| `reasons` | Reason[] | Yes | Nonempty; each has `requirementId`, plus `fixId` and `findingId` for `fix` plans (C6). |

**Instruction**: required `type` (`command` or `manual`) and `description`;
`command` (string) is required for type `command`. Instructions are
informational and never executed (C5).

## 4. Semantic rules

Structural validation alone cannot establish these rules. The validator checks
them and reports diagnostics with JSON Pointer paths and stable codes.

- `create` requires `before: null`. `modify` and `delete` require a `before` hash.
- `delete` has no `content` or `after`.
- `after.sha256` equals the SHA-256 of the UTF-8 bytes of `content`.
- A `modify` whose `after` hash equals its `before` hash is invalid: no-op
  changes are forbidden, so a conforming project produces an empty plan.
- Paths are unique. They also stay unique when compared case-insensitively, so a
  plan cannot write two files that collide on case-insensitive filesystems.
- No path is a prefix directory of another changed path, unless the directory is
  being created implicitly by a `create`.
- `fix` plans require `source.reportId`, and every reason carries `fixId` and
  `findingId`. `install` reasons carry no `findingId`.
- When canonical requirements are supplied, every `requirementId` must resolve.
  When the source report is supplied, every `findingId` must exist in it with a
  matching `remediation.fixId`. Missing context produces warnings, never claims
  of verification.
- `content` contains no NUL characters; binary content is rejected (C7).
- When current file contents are supplied, a `modify` must keep the file's
  line-ending style and final-newline presence (C11). Without them, the rule is
  reported as unverified, never as satisfied.
- Size limits (proposal): 2 MiB per file content and 32 MiB per plan.

## 5. Application semantics

These rules define how a valid plan is applied, by `install`, `fix` or
`nes apply` (C3).

1. Validate the plan structurally and semantically. Invalid plans exit `1`.
2. Enforce the working tree policy: a dirty tree or a project without Git is
   refused with exit `1` unless `--force` is given.
3. Resolve every path inside the project root. Refuse absolute paths, traversal,
   and paths that resolve through a symbolic link.
4. Verify every precondition: for `create`, the file does not exist; for
   `modify` and `delete`, the current bytes hash to `before.sha256`. Any mismatch
   writes nothing and exits `1`.
5. Show the derived diff, with deletions highlighted, and ask for confirmation
   unless `--yes` is given. Declining exits `4`; `--dry-run` stops here with `0`.
6. Write the changes. Preserve existing file modes; new files use default
   permissions (C10). Create missing parent directories. If any write fails,
   restore every changed file from the previous content kept in memory, remove
   created files and directories, and exit `1`.
7. Print the instructions (C5). Exit `0`.

Usage errors exit `64`; interruption with Ctrl+C before writing exits `130`.

## 6. Deliverables

- `specifications/change-plan.md`: normative specification, self-contained,
  following the Assessment Protocol's conventions, and linked from
  `specifications/README.md`.
- `schemas/v1/change-plan.schema.json`, reusing `common.schema.json`
  definitions (Path, Version, RequirementId, Limitation).
- Generated TypeScript types through `pnpm generate:contracts`.
- `nes-core` exports: structural validation through `validateStructure`, a
  `validateChangePlan(input, context)` semantic validator, and a pure helper
  that derives a display diff from a plan and the current file contents.
- Fixtures: valid `install` and `fix` plans, an empty plan, a non-TypeScript
  domain, and invalid plans for each semantic rule.
- An `@nardini/nes-core` minor changeset.

Applying plans (`nes apply` and the filesystem writer) is implemented with the
consumer commands in work item 003.

## 7. Verification requirements

| Scenario | Expected |
| --- | --- |
| Valid install, fix and empty plans | Pass structural and semantic validation. |
| Normative examples | Equal validated fixtures, preventing documentation drift. |
| Unsupported `schemaVersion`, unknown fields, unsafe paths | Rejected. |
| Operation/precondition mismatches (`create` with a hash, `delete` without one) | Rejected. |
| `after.sha256` that does not match `content` | Rejected. |
| No-op `modify` | Rejected. |
| Duplicate and case-colliding paths | Rejected. |
| `fix` plan without `source.reportId`, `fixId` or `findingId` | Rejected. |
| Unknown `requirementId` with supplied requirements | Rejected; without context, a warning. |
| `findingId` absent from the supplied source report | Rejected; without the report, a warning. |
| Binary content and oversized content | Rejected. |
| `modify` that converts CRLF to LF or drops a final newline, with current contents supplied | Rejected; without them, a warning. |
| `create` and `modify` in fixtures with CRLF and LF files | Plans keep each file's style; new files follow the declared or predominant convention. |
| Mode field in a change | Rejected as an unknown property (C10). |
| Display diff | Deterministic for the same plan and file contents; deletions are marked. |
| Generated types | Stale output fails `pnpm validate:contracts`. |

## 8. Execution order

1. Write the specification and schema; regenerate types.
2. Implement the semantic validator and the display-diff helper, with fixtures
   and tests.
3. Update `README.md` and `AGENTS.md`, add the changeset, and run every check.
