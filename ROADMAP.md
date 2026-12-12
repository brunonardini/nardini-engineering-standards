# NES roadmap

This roadmap explains why NES exists, what it can do today and what comes next.
It describes direction, not dates. Plans change as real projects use NES.

## Mission

Make engineering expectations executable. NES turns the standards a team cares
about into versioned assets that people and AI agents read, apply and verify the
same way, so quality comes from the process instead of from memory and code
review alone.

## Vision

Any project, in any language, can adopt an engineering standard with one command,
learn exactly where it stands, and reach compliance through small reviewable
changes. Deterministic checks run everywhere without API keys or LLMs. AI agents
handle only what needs judgment, through open contracts that work with any model,
agent or editor. Standards evolve like software: versioned, tested and released
independently, and NES itself complies with every standard it distributes.

## Now

Implemented in this repository (new changes require an owner-approved release
before they are available on npm):

- **TypeScript Engineering Standard** (`typescript`, alias `ts`): 17
  requirements across documentation, compiler, modules and linting, with agent
  rules, the `nes-doctor-typescript` skill and quality-gate definitions.
- **`nes` CLI** ([`@nardini/nes-cli`](packages/nes-cli/README.md)):
  - `nes doctor <domain>`: read-only diagnosis.
  - `nes doctor <domain> --check`: the same diagnosis with enforcement exit codes
    for CI, replacing the former top-level `validate` command.
  - `nes plan typescript`: interactive adoption planning using the doctor engine;
    explicit selections support unattended use. Asks for a temporary directory,
    suggesting `.nes/`, or accepts `--directory` / an exact `--output`. Offers an
    explicitly approved `/.nes/` rule in `.gitignore`; never stages files or
    applies proposals. Choices cover configuration,
    missing development dependencies, skills and rules for Codex and Claude Code.
    Only choices producing applicable file changes are listed. With no actions,
    it reports assessed compliance and outstanding reviews without writing a plan.
  - `nes requirements list|show`: requirement content and semantic guidance.
  - `nes report validate`: validation of reports, including derived reports
    produced by agent skills.
  - JSON Diagnostic Reports with `--format json`, written only to stdout or to an
    explicit `--output` path.
- **Assessment Protocol v1** ([`@nardini/nes-core`](packages/nes-core/README.md)):
  Engineering Requirement, Assessment Result, Diagnostic Report, Change Plan and Adoption Plan
  contracts, with [specifications](specifications/README.md), JSON Schemas,
  validators and aggregation.
- **Trusted checks** ([`@nardini/nes-gates`](packages/nes-gates/README.md)) that
  read project files as data and never execute project code.
- **Registry** ([`@nardini/nes-registry`](packages/nes-registry/README.md)):
  deterministic, hash-verified distribution of standards, rules, skills and gate
  definitions, versioned independently of the engine.
- **Self-compliance**: this repository is validated against the TypeScript
  standard in CI.
- **Releases**: independent package versions with an owner-approved npm release
  process ([RELEASING.md](RELEASING.md)).
- **Apply reviewed plans.** `nes apply <plan>` applies exactly the project changes
  and scoped artifacts selected with `plan`. Validate every target and hash,
  list affected files and operations, offer the full diff with `--diff`, confirm
  (or use `--yes`), support `--dry-run`, refuse dirty or
  non-Git projects unless `--force` is explicit, and roll back on write failure.
  Never execute plan instructions, package managers or project code. Configuration
  edits remain minimal, idempotent and free of NES marks; selected agent artifacts
  are explicit installations. No top-level `fix` command is planned.
- **Install individual artifacts.** `nes install <type> <artifact-id>`, for example
  `nes install skill nes-doctor-typescript`, plans and applies only the requested
  artifact through the same machinery. Artifact IDs identify their TypeScript
  domain without a redundant domain argument or separate `skills install` command.
  Supports TypeScript skills, rules and individual development libraries.

## Next

The consumer commands, so that adopting a standard needs no manual setup:

- **Registry resolution.** Download `@nardini/nes-registry` from npm over HTTPS
  without running npm, verify it, cache it in the operating system cache
  directory and support offline use. This removes the `--registry` option from
  everyday use. Opt-in configuration (`--config`) for pinning Registry versions.
- **Report rendering.** `nes report render`, presenting derived reports with the
  same output as `doctor`, as text or Markdown.
- **Expand planning safely.** Add supported edits for existing ESLint configurations,
  tested source remediations and dependency compatibility decisions. Preserve
  explicit limitations until each transformation is reliable.
- **TypeScript Documentation Standard.** The complete distributable standard for
  TypeScript documentation comments.

## Later

Directions under consideration. None of these is committed yet:

- More domains beyond TypeScript, each with its standard, rules, skills and
  checks.
- Private and mirrored npm registries, without exposing or copying credentials.
- Waivers with scope, justification, owner and expiry; SARIF output; comparison
  between runs.

## Only with a concrete need

NES prefers simplicity over premature abstraction. These wait until a real need
justifies them:

- Adapters for specific agents or editors.
- Dedicated configuration packages.
- A documentation portal.
- Splitting a domain's checks into its own package, when its dependencies (for
  example native or very large tools) justify it.

## Help shape the roadmap

Open an issue to propose a standard, report a gap or share how you use NES. To
contribute code or content, read [CONTRIBUTING.md](CONTRIBUTING.md).
