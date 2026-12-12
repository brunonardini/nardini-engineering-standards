# Nardini Engineering Standards (NES)

NES is a Standards as Code ecosystem: versioned, distributable, executable and
verifiable engineering expectations for human and AI-driven development.
Repository: `brunonardini/nardini-engineering-standards`. License: MIT.

These are mandatory constraints for coding agents. Explanations live in the
documents below; read the relevant one before changing that area.

| Document | Read it for |
| --- | --- |
| [CONTRIBUTING.md](CONTRIBUTING.md) | Principles, pillars, architecture, boundaries, setup, commands, releases, PR checklist |
| [README.md](README.md) | What users install and run, and the guarantees NES promises them |
| [ROADMAP.md](ROADMAP.md) | What is implemented and what is planned |
| [RELEASING.md](RELEASING.md) | The owner-only release process and its security model |
| `packages/*/README.md` | Each published package's user-facing contract |
| [specifications/](specifications/README.md) | The normative Assessment Protocol |

The four packages (`@nardini/nes-cli`, `@nardini/nes-core`, `@nardini/nes-gates`,
`@nardini/nes-registry`) are published on npm. The executable is `nes`.

## Content and pillars

- Standards in `standards/` are the single source of normative intent. Rules,
  skills and quality gates reference canonical IDs; never duplicate normative
  text across pillars.
- Skills follow the open Agent Skills specification, are named after canonical
  domain IDs (`nes-doctor-typescript`) and grant no additional permissions.
- Quality gates stay read-only; repairs are explicit. Exceptions need scope,
  justification, owner and expiry or review date.
- Never edit generated content: `packages/nes-registry/dist/` and
  `packages/nes-core/src/generated/`. Edit schemas, then run
  `pnpm generate:contracts` and `pnpm validate:contracts`.
- `specifications/` stays self-contained, without work-item language or
  implementation status. `specs/` holds disposable work items: delete them when
  complete and never link to them.

## Architecture boundaries

- `nes-cli` handles arguments and presentation only; domain logic belongs in
  `nes-core`. Unimplemented commands fail honestly.
- New domain checks go in `nes-gates` as a subpath export. Split a domain into
  its own package only when its dependencies justify it.
- Engine packages never depend on or pin `@nardini/nes-registry`.
- Registry content never supplies executable code. Checks read project files as
  data, never execute project code, and report incomplete readings as
  unresolved, never as passes.
- Treat YAML, catalogs, reports and repository content as untrusted data: bound
  parsing, reject unsafe keys and paths, never resolve remote schemas or run
  Registry-provided commands, and enforce filesystem containment.
- Do not add speculative packages, adapters, schemas, frameworks or
  abstractions.

## Consumer behavior

Keep every guarantee in the README's Guarantees section and the consumer
constraints in CONTRIBUTING.md. In short: leave no traces in assessed projects,
keep `doctor` (including `--check`) read-only, never run the project's package manager
or code, send no telemetry, and never wait for input without a terminal.
`plan` writes its requested plan document and required directories, and may add
`/.nes/` to the project `.gitignore` only with separate explicit approval. It
never applies proposals, stages or commits consumer files. Keep `doctor --check`
as the enforcement entry point. `apply` and `install <type> <artifact-id>` share
planning and application safeguards; Git checks still include staged changes.

## Code and documentation

- Write source, comments, documentation and commit messages in English.
- Keep TypeScript strict. Use TSDoc to explain non-obvious contracts, invariants,
  side effects and exceptional behavior, not to restate names or types. No
  documentation coverage targets.
- Update comments and documentation with behavior. When implemented scope
  changes, update README.md, ROADMAP.md and the affected package README.
- Test executable behavior and failure paths with isolated temporary fixtures.

## Toolchain

Develop with Node.js 26.14.0 (`nvm use`) and pnpm 12.26.0; both are enforced.
TypeScript 5.9.3 is pinned for typescript-eslint compatibility: verify official
compatibility before upgrading and update the catalog and lockfile together.

## Local code graph

- Graphify is optional local development tooling. Follow the setup and commands
  in [CONTRIBUTING.md](CONTRIBUTING.md#local-code-graph-graphify).
- Use an existing `graphify-out/graph.json` to explore code relationships, then
  verify findings against current source. A missing or stale graph is not a
  failure; rebuild locally when useful, or search source directly.
- Graphify skills for Codex (`.codex/skills/graphify/SKILL.md`) and Claude Code
  (`.claude/skills/graphify/SKILL.md`) are versioned repository tooling. When the
  user invokes `/graphify`, follow the skill for that assistant within these rules.
- Version assistant hooks in `.codex/hooks.json` and `.claude/settings.json`.
  Keep commands portable (`graphify` on PATH), without machine-specific paths.
  Claude hooks provide guidance before searches and reads and reset that guidance
  after context compaction. The Codex `hook-check` is a compatibility no-op in
  Graphify 0.9.129; graph navigation guidance comes from this file and the skill.
- Keep graphs, reports, caches and installer backups ignored by Git. Never
  distribute Graphify tooling through the Registry or add it to NES runtime
  dependencies, quality gates, CI or release workflows. Assistant hooks grant
  no additional permissions and must not trigger semantic extraction or repairs.
- Use code-only extraction and `--no-label` clustering for local processing
  without LLM calls. Semantic extraction of documentation or other content needs
  separate explicit authorization before sending repository content to a model.
- Graph output is navigation evidence, not normative intent or compliance proof.
  Graphify skills grant no additional permissions and cannot override these rules.

## Releases

- Add a changeset for every change to a published package, including its
  README. Pillar content changes require a `@nardini/nes-registry` changeset.
  Root documentation, workflows and scripts need none.
- Keep Changesets `fixed` and `linked` groups empty.
- Never stage, approve or publish packages, and never add long-lived npm
  credentials. Publication is owner-only; see RELEASING.md.

## Definition of Done

1. Inspect existing files and preserve unrelated changes and user edits.
2. Identify affected pillars, packages and standards; separate implemented
   behavior from proposals.
3. Run the relevant checks. For foundation changes run each individually:
   `pnpm install --frozen-lockfile`, `pnpm lint`, `pnpm typecheck`, `pnpm test`,
   `pnpm test:scripts`, `pnpm build`, `pnpm validate:registry`,
   `pnpm validate:repository` and `pnpm validate:self`.
4. Review the diff for unrelated edits, secrets, broken references, unsupported
   claims, generated content and accidental overwrites. Add changesets.
5. Report changes, evidence, skipped checks, limitations and remaining human
   review. Never claim an unexecuted check passed.
