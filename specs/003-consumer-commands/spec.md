# NES Consumer Commands

- **Status:** Partially implemented; application, artifact installation, Registry
  transport and report rendering remain pending.
- **Language:** English.

## Current approach

The consumer workflow is diagnosis, explicit planning and separate application:

- `nes doctor <domain>` performs the read-only diagnosis.
- `nes doctor <domain> --check` uses exactly the same diagnosis and enforces
  mandatory compliance through exit codes. The top-level `validate` command is
  removed; `report validate` remains available.
- `nes plan <domain>` uses the doctor engine, asks which changes to include and
  writes `nes-<canonical-domain>-plan.json`, or an explicit output. TypeScript is
  implemented first. No proposed changes are applied.
- `nes apply <plan>` will apply exactly the reviewed plan after verifying every
  target and precondition.
- `nes install <type> <artifact-id>` will provide a focused installation shortcut
  through the same planning and application machinery. The artifact identifies
  its domain; there is no redundant domain argument.

There are no separate `fix` or `skills install` commands in this approach.

## Implemented planning

The Adoption Plan composes unchanged installation Change Plans for the project
and scoped agent artifacts, and embeds the original report and explicit choices.
The planner supports TypeScript compiler and module settings, new ESLint
configuration, simple lint scripts, missing development dependencies, and Codex
or Claude Code skills and rules. Existing different artifacts and unsupported
configuration remain explicit limitations. Source documentation requiring judgment
is not rewritten. Every supported file change has hashes, complete final content
and canonical requirement references.

Selections do not waive requirements. A valid or empty plan is not proof of
compliance. Existing dependency versions are preserved; exact missing versions
come from bounded Registry tooling metadata. NES does not execute package
managers, project code, Registry commands or plan instructions.

Interactive planning uses Inquirer. `--include` and `--all` provide explicit
unattended selections; `--list` discovers choices. Without a terminal, no prompt
starts. Artifact scope is explicit: user scope is recommended and is the
unattended default. Project scope is available. Codex user rules are unsupported;
Codex project rules do not overwrite existing `AGENTS.md` content.

## Remaining implementation

1. `apply`: validate the whole Adoption Plan, resolve all project and user targets,
   verify hashes before any write, present diffs and obtain confirmation. Support
   `--yes`, `--dry-run` and explicit `--force` for dirty or non-Git projects.
   Roll back all sections if a write fails. Never execute instructions. Refusal
   exits 1, declined confirmation 4, interruption before writing 130 and invalid
   invocation 64. Every prompt needs an unattended equivalent.
2. `install <type> <artifact-id>`: resolve an offered skill, rule or development
   library and reuse planning and application. Never run a package manager.
3. Registry resolution: download npm tarballs directly over HTTPS, verify npm
   integrity and manifest hashes, reject unsafe extraction, cache outside projects
   and support offline operation. Engine versions remain independent of Registry
   versions. Private authentication requires a separate explicit design.
4. Report rendering: text and Markdown presentation of validated derived reports.
5. Extend the planner only with tested transformations; retain honest limitations
   for unsupported ESLint configurations, dependency compatibility, ambiguous
   module migrations and semantic documentation corrections.

## Verification

Keep isolated fixtures for read-only diagnosis, enforcement exits, planning on
projects with and without TypeScript, explicit selections, invalid categories,
JSONC preservation, idempotency, symlink refusal, artifact conflicts and plan
non-overwrite. Application tests must cover stale hashes, cross-scope rollback,
Git safeguards, explicit approval and containment before writing.

Keep this disposable document until the remaining consumer work is complete,
then delete it. Durable contracts and behavior belong in specifications, source
and user documentation.
