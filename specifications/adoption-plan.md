# Adoption Plan

Version: **1.0.0**. Normative keywords, shared types, security restrictions and
version policy follow the [protocol conventions](README.md).

## 1. Purpose

An Adoption Plan records a diagnosis and explicit choices about adopting a domain.
It groups project configuration changes and separately scoped agent artifacts.
Generating a plan never applies its proposed changes, installs dependencies or
executes instructions. Selecting a subset does not waive unselected requirements
or change the diagnosis's compliance result.

## 2. Data model

| Property | Required | Meaning |
| --- | --- | --- |
| `schemaVersion` | Yes | `1.0.0`. |
| `id` | Yes | Nonempty opaque plan identifier. |
| `domain` | Yes | Canonical domain ID, never an alias. |
| `report` | Yes | Original Diagnostic Report used to determine the project state. |
| `selections` | Yes | Unique explicit choice IDs. An empty selection is valid. |
| `project` | Yes | An installation Change Plan for ordinary project changes. |
| `artifacts` | Yes | Explicit agent artifact targets, each with its own Change Plan. |

All subordinate Change Plans MUST use `kind: install`, the same canonical domain
and identical engine, Registry and standard versions. These versions MUST agree
with the original report. Each file change MUST reference canonical requirements.
The original report is diagnostic evidence, not proof that its snapshot is current
or that applying the plan will achieve compliance. File hashes are application
preconditions. Semantic observations MUST NOT be presented as automatic fixes.

The existing [Change Plan](change-plan.md) contract is unchanged. It remains the
unit for paths, complete final contents, hashes, reasons, instructions, limits,
convention preservation and rollback. An Adoption Plan composes those units.

## 3. Artifact targets

An artifact has required `id`, `type` (`skill` or `rule`), `host` (`codex` or
`claude-code`), `scope` (`user` or `project`) and `plan` (an installation Change
Plan). No absolute filesystem root is stored. Project scope uses the selected
project root; user scope uses the applying user's home directory. Reviewers MUST
see the resolved root before approving application.

Paths are normalized POSIX paths relative to that root:

| Artifact | Allowed destination |
| --- | --- |
| Codex skill | `.agents/skills/<artifact-id>/` and files below it. |
| Claude Code skill | `.claude/skills/<artifact-id>/` and files below it. |
| Claude Code rule | `.claude/rules/<artifact-id>.md`. |
| Codex project rule | `AGENTS.md`. |

Codex user rules are not an allowed target. Every artifact target tuple
(`type`, `id`, `host`, `scope`) MUST be unique. Paths MUST NOT collide, including
case-insensitive and Unicode-normalized comparisons, or have file/directory
conflicts across sections sharing a physical scope. Project changes and
project-scoped artifacts share a scope; all user-scoped artifacts share another.
Every path MUST remain contained in its declared target and MUST NOT follow links.

Registry artifacts are data. Installing a skill grants no permission to execute
its content or project code. The planner preserves existing different artifacts
and records conflicts as limitations. Identical installed content produces no
file change. Artifact bytes are copied without producer-added content.

## 4. Selection and incomplete planning

Choice IDs identify available planner operations, not new requirements.
Canonical requirement IDs identify configuration choices; `libraries` selects
missing development dependencies; `skill:<host>` and `rule:<host>` select the
domain's corresponding artifacts. Unknown or category-excluded choices MUST be
rejected. Choices and their required tooling MUST be explained before selection.
An available choice MUST produce at least one valid file change in its resolved
project or artifact destination when proposed independently. Already satisfied
choices and operations limited to manual instructions MUST NOT be listed as
available actions. Discovery MUST remain read-only.

Unsupported configurations, conflicting artifacts, unverified dependency
compatibility and source corrections requiring judgment MUST be recorded as
limitations or manual instructions. Empty plans are valid and MUST NOT be
reported as evidence of compliance. Instructions are informational and MUST
never be executed by a plan consumer.

## 5. Validation and application

Validate structure, the embedded report and every subordinate Change Plan.
With canonical requirements, verify references and report semantics. Without
context, report what was not verified rather than asserting verification.
Enforce aggregate content limits across the entire Adoption Plan, not just each
section. Its project and artifact changes together carry at most 32 MiB of final
UTF-8 content; each change remains bounded by 2 MiB.

Before applying, validate every target, verify all preconditions, show every
affected file with its operation and resolved scope root, and obtain approval.
The complete exact diff MUST be available on explicit request. Group shared
destinations and repeated review notes; distinguish deletions explicitly. Manual
instructions are presented after successful application and are never executed.
A mismatch aborts before any target is written.
Application MUST follow Change Plan safeguards across all sections as a single
operation, including restoration of prior contents when a write fails. No
instruction is executed. A plan document being valid alone does not prove
filesystem containment, provenance authenticity or current preconditions.

## 6. Plan document output

Requesting plan generation explicitly requests a document named
`nes-<canonical-domain>-plan.json` inside a selected temporary directory. Interactive
generation MUST ask for that directory and suggest `.nes/` relative to the project.
Unattended generation defaults to `.nes/` and MUST accept an explicit directory.
An explicit output file path bypasses directory selection. When no
actions are available, the command MUST report the assessed state without
writing a document. Missing automatic actions MUST NOT imply that unresolved
requirements are compliant. An empty selection writes a document only when an
output path was explicitly requested and actions were available. Existing
files MUST NOT be overwritten. Apart from the document and required parent
directories, only the separately approved ignore edit below may be written;
none of the planned project or user changes are applied. The document may contain project source or
configuration content and SHOULD be created with owner-only permissions where
the platform supports them. New directories SHOULD use owner-only permissions.
Directory traversal through symbolic links and collisions with planned targets
MUST be rejected. No hidden metadata, backups or caches are created in the project.

When the project-root `.nes/` directory is used, planning MUST check whether the
project `.gitignore` effectively ignores it. If not, interactive planning MUST
offer to append `/.nes/`. The edit requires separate confirmation, with an
unattended equivalent. Declining the edit MUST NOT prevent saving the plan.
Existing comments, rules and newline style MUST be preserved; effective ignore
rules MUST NOT be duplicated. On write failure, restore prior ignore content
and remove the new plan and empty directories, reporting restoration failures.
No files are staged or committed. An ignore edit is itself a working-tree change
and MUST NOT bypass application Git checks. Plan documents are retained for review.

Interactive selection MUST have unattended equivalents. Without a terminal,
explicit choices are required and no prompt may start. User scope is recommended
for agent artifacts and is the default when unattended. Cancellation before
document writing produces no document.
