# Change Plan

Version: **1.0.0**. Normative keywords, shared types, security restrictions and
version policy are defined in [the protocol conventions](README.md).

## 1. Purpose

A Change Plan is the canonical description of the file changes an operation
intends to make to a project, such as installing a standard's configuration or
applying automatic remediations. It is computed before anything is written, so
people and agents can review exactly what will change and why. A reviewed plan
can be applied exactly as approved. Applying a valid plan produces the same
files as the same change made by hand: plans carry no producer marks into the
project.

## 2. Data model

| Property | Type | Required | Meaning |
| --- | --- | --- | --- |
| `schemaVersion` | SemVer string | Yes | Contract version. |
| `id` | string | Yes | Opaque plan identifier. |
| `kind` | `install` \| `fix` | Yes | Producing operation. |
| `domain` | identifier | Yes | Canonical domain ID of the standard. |
| `versions` | Versions | Yes | `engine`, `registry` (SemVer) and `standards` (map of domain ID to SemVer). The domain's standard version is required. |
| `source` | object | For `fix` | `reportId`: the Diagnostic Report the remediations come from. Forbidden for `install`. |
| `changes` | Change[] | Yes | File changes. An empty list means the project already conforms. |
| `instructions` | Instruction[] | Yes | Actions left to the user. |
| `limitations` | Limitation[] | No | Requirements that could not be planned, with reasons. |

A plan is produced against a resolved Registry; unlike a Diagnostic Report, its
`registry` version is never `null`.

### 2.1 Change

| Property | Type | Required | Meaning |
| --- | --- | --- | --- |
| `path` | Path | Yes | Repository-relative file path; never the repository root. |
| `operation` | `create` \| `modify` \| `delete` | Yes | What happens to the file. |
| `before` | `{ sha256 }` \| `null` | Yes | SHA-256 of the file's bytes before the change; `null` means the file must not exist. |
| `content` | string | For `create` and `modify` | Complete final content of the file. |
| `after` | `{ sha256 }` | For `create` and `modify` | SHA-256 of the UTF-8 encoding of `content`. |
| `reasons` | Reason[] | Yes | Nonempty justification for the change. |

A Reason has a required `requirementId` and, in `fix` plans, a required `fixId`
and `findingId`. `install` reasons reference requirements only.

### 2.2 Instruction

An Instruction has a required `type` (`command` or `manual`) and `description`;
`command` is required for type `command` and forbidden otherwise. Instructions
describe actions the user performs, such as installing dependencies after a
manifest edit. Applying a plan never executes an instruction.

## 3. Operations and preconditions

- `create` requires `before: null`, `content` and `after`. The file must not
  exist when the plan is applied.
- `modify` requires a `before` hash, `content` and `after`. The file's current
  bytes must hash to `before.sha256`. A modification whose `after` hash equals
  its `before` hash is invalid: plans contain no no-op changes, so a conforming
  project produces an empty plan and repeating an operation is idempotent.
- `delete` requires a `before` hash and has no `content` or `after`. Presenters
  must highlight deletions.
- Each path changes at most once. Paths must also stay distinct when compared
  case-insensitively after Unicode NFC normalization, and no changed path may be
  an ancestor directory of another changed path.
- Plans define no file modes. Created files receive the platform's default
  permissions; modified files keep their existing mode.

Dependency changes are ordinary file changes to the dependency manifest. The
package-manager command that updates the lockfile is an Instruction.

## 4. Content

- Content is UTF-8 text. Content containing NUL characters or unpaired
  surrogates is rejected; binary files are not supported.
- A single change carries at most 2 MiB of content, and a plan at most 32 MiB.
- `modify` keeps the current file's line-ending style (LF or CRLF) when the file
  uses one consistently, and keeps the presence or absence of a final newline.
- `create` follows the project's declared convention (`.editorconfig` or
  `.gitattributes`), otherwise the project's predominant style, otherwise LF.
- Content follows the project's other conventions, such as indentation and key
  order, and contains no producer marks: no banners, generated-by comments,
  producer-specific fields or dependencies.

## 5. Validation

Validation is structural, then semantic. Semantic validation checks the rules
in Sections 2 to 4 that the schema cannot express, and reports diagnostics with
JSON Pointer paths and stable codes. With caller-supplied context it also
verifies:

- **Canonical requirements:** every `requirementId` resolves.
- **Source report:** for `fix` plans, the report ID matches `source.reportId`,
  and each reason's `findingId` belongs to an assessment of the same requirement
  whose finding has an `automatic` remediation with the same `fixId`.
- **Current files:** each change's precondition holds, and each `modify` keeps
  line endings and final-newline presence.

Missing context produces warnings stating what was not verified; it never
counts as verification.

## 6. Application

Applying a plan follows this order:

1. Validate the plan. An invalid plan is never applied.
2. Refuse a dirty working tree, or a project without a version-control working
   tree, unless the user explicitly accepts the risk.
3. Resolve every path inside the project root. Refuse absolute paths, traversal
   and paths that resolve through symbolic links.
4. Verify every precondition. Any mismatch aborts before writing.
5. Show every affected file, its operation and resolved destination, and obtain
   confirmation unless the user approved unattended application. The complete
   derived diff MUST be available on explicit request. Deletions MUST be clearly
   distinguished. Present relevant limitations before approval, without repeated
   warnings. A preview-only run stops here.
6. Write every change, creating missing parent directories. If any write fails,
   restore every changed file to its previous content, remove created files and
   directories, and report the failure. Nothing is written outside the project.
7. Present the instructions without executing them.

Command-line applications use these exit codes: `0` applied, previewed, or
nothing to change; `1` invalid plan, refused working tree, failed precondition
or failed write; `4` confirmation declined, nothing changed; `64` invalid
invocation; `130` interrupted before writing.

## 7. Example: install plan

```json
{
  "schemaVersion": "1.0.0",
  "id": "plan-001",
  "kind": "install",
  "domain": "typescript",
  "versions": {
    "engine": "1.0.0",
    "registry": "1.0.0",
    "standards": {
      "typescript": "1.0.0"
    }
  },
  "changes": [
    {
      "path": "eslint.config.js",
      "operation": "create",
      "before": null,
      "content": "import tsdoc from 'eslint-plugin-tsdoc';\n\nexport default [{ files: ['**/*.ts'], plugins: { tsdoc }, rules: { 'tsdoc/syntax': 'error' } }];\n",
      "after": {
        "sha256": "b033c3c49af8445bb58bcc1b628fc93376aaf936687b64d19d1350a0553b4eb5"
      },
      "reasons": [
        {
          "requirementId": "TS-DOC-001"
        }
      ]
    },
    {
      "path": "package.json",
      "operation": "modify",
      "before": {
        "sha256": "d084d5f10366f61aa01f37c04f7aa6fa34f3dc45376efa4e32c47377beab662e"
      },
      "content": "{\n  \"name\": \"example-api\",\n  \"private\": true,\n  \"devDependencies\": {\n    \"eslint\": \"10.16.0\",\n    \"eslint-plugin-tsdoc\": \"0.5.4\",\n    \"typescript\": \"5.9.3\"\n  }\n}\n",
      "after": {
        "sha256": "6222916a472e75453716fe98a382fffe31d6fad9659ce0f795de3957a50d4ae2"
      },
      "reasons": [
        {
          "requirementId": "TS-DOC-001"
        }
      ]
    }
  ],
  "instructions": [
    {
      "type": "command",
      "description": "Install the added development dependencies.",
      "command": "pnpm install"
    }
  ]
}
```

## 8. Example: fix plan

The fix plan below remediates a finding of the source report whose remediation
is `automatic` with `fixId` `typescript.documentation.syntax`.

```json
{
  "schemaVersion": "1.0.0",
  "id": "plan-002",
  "kind": "fix",
  "domain": "typescript",
  "versions": {
    "engine": "1.0.0",
    "registry": "1.0.0",
    "standards": {
      "typescript": "1.0.0"
    }
  },
  "source": {
    "reportId": "report-001"
  },
  "changes": [
    {
      "path": "packages/api/src/users.ts",
      "operation": "modify",
      "before": {
        "sha256": "942ea77549c2bd5bd430ba34a9c30ff151c0f05142555aff97ef036356cf3e2f"
      },
      "content": "/**\n * Finds a user by identifier.\n * @returns The user, when found.\n */\nexport function getUserById(id: string): User | undefined {\n  return users.get(id);\n}\n",
      "after": {
        "sha256": "9df8a8b375d3a3e52e7eff533feccefb773e9c4911181544c29be3412d78239c"
      },
      "reasons": [
        {
          "requirementId": "TS-DOC-001",
          "fixId": "typescript.documentation.syntax",
          "findingId": "finding-001"
        }
      ]
    }
  ],
  "instructions": []
}
```
