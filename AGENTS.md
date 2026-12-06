# Nardini Engineering Standards (NES)

## Purpose and operating model

Nardini Engineering Standards (NES) is a Standards as Code project for human and AI-driven software development. Its purpose is to make engineering expectations versioned, installable, synchronizable, and verifiable throughout the development lifecycle.

NES applies the philosophy of Infrastructure as Code (IaC) to engineering practices: declare the desired state, review changes in version control, reproduce adoption, and detect drift. It applies the philosophy of Policy as Code to quality: express requirements as explicit policies and evaluate them through repeatable checks.

Treat NES as an executable engineering system. Written guidance provides intent and rationale; rules, reusable workflows, configuration, and automated gates make that guidance operational. Where a requirement needs human judgment, define the review criteria and evidence instead of claiming automatic enforcement.

This file guides agents contributing to NES. It also describes the intended architecture for projects adopting NES. It does not grant agents additional permissions in those projects.

## Current state and proposed structure

At the time this file was introduced, the repository contained `README.md` and `LICENSE`. The directories and CLI below are planned architecture, not existing implementations. Do not report planned features as available.

Organize future work around these four pillars:

```text
nardini-engineering-standards/
├── AGENTS.md
├── README.md
├── LICENSE
├── standards/       # Engineering Standards
├── rules/           # Agent Rules
├── skills/          # Agent Skills
└── quality-gates/   # Engineering Quality Gates
```

Create directories when they contain a concrete contribution. CLI implementation, packaging, configuration formats, and integrations should be introduced with their own documented decisions.

## 1. Engineering Standards

Engineering Standards define the expected properties of software and the reasoning behind them. They cover topics such as architecture, maintainability, naming, documentation, testing, security, accessibility, and operational reliability.

When adding or changing a standard:

- Define its scope, rationale, and actionable requirements.
- Distinguish mandatory requirements from recommendations and examples.
- Include examples that clarify application and exceptions.
- Assign a stable identifier so rules, skills, and gates can reference it.
- Identify how compliance is checked: automatically, through human review, or through both.
- Keep technology-specific guidance scoped to the relevant stack.

Standards are the source of engineering intent. Other pillars must reference that intent consistently.

## 2. Agent Rules

Agent Rules translate standards into explicit constraints and instructions for AI agents working in a repository.

Rules should specify when they apply, what behavior is required, and how completion is demonstrated. Keep them concise, scoped, and compatible with the target agent's supported instruction format.

Agents contributing to NES must:

- Inspect existing files and applicable repository instructions before editing.
- Preserve unrelated files, user changes, and existing conventions.
- Make focused changes that satisfy the requested outcome.
- Write repository documentation and instructions in English.
- Reference canonical standards rather than maintaining conflicting copies.
- Respect the host environment's instruction hierarchy and the user's authorized scope.
- Report unresolved conflicts, unavailable checks, and implementation gaps explicitly.
- Never claim that a check ran or passed without evidence.

Agent-specific adapters may render shared rules into supported formats. They must preserve meaning and clearly identify generated content.

## 3. Agent Skills

Agent Skills package repeatable engineering workflows that agents can execute to apply standards. Examples include reviewing an API contract, improving documentation, or investigating a failing quality gate.

Each skill should define:

- Purpose, scope, and activation conditions.
- Required inputs, prerequisites, and permitted actions.
- A concrete workflow with decision points.
- Expected outputs and completion criteria.
- Applicable standards and validation steps.
- Failure handling and any steps requiring human judgment.

Keep skills modular and reusable. Separate workflow instructions from supporting scripts and resources. Document tool dependencies and verify executable examples where practical. A skill must not imply permissions beyond those granted by the user and environment.

## 4. Engineering Quality Gates

Engineering Quality Gates evaluate changes against the applicable standards and produce evidence suitable for local development and CI.

Gates may include formatting, linting, type checking, tests, documentation checks, architecture constraints, dependency policies, and security checks. Introduce gates only when their scope and supporting tooling are defined.

Each gate must document its standard references, inputs, prerequisites, invocation, pass/fail criteria, and remediation guidance. Automated gates should produce deterministic results for the same inputs and pinned tool versions, with meaningful exit codes.

Distinguish blocking failures, advisory findings, execution errors, and checks requiring human review. Missing tooling or skipped checks must remain visible. Exceptions should be explicit, scoped, justified, and reviewable; define an owner and expiry or review date where appropriate.

Keep validation read-only by default. Any repair action must be explicit and reviewable.

## Planned CLI: `nes-cli`

`nes-cli` is the planned interface for installing, synchronizing, and validating NES in consuming repositories. It is not implemented or published by this change. The commands below are a proposed interface, not instructions that can currently be run:

```text
nes-cli install
nes-cli sync
nes-cli validate
```

| Planned command | Intended responsibility |
| --- | --- |
| `nes-cli install` | Install a selected NES version and applicable standards, rules, skills, and gate configuration into a project. Record the selected version, profile, and managed artifacts for reproducibility. |
| `nes-cli sync` | Reconcile NES-managed artifacts with the selected version and configuration. Detect drift and local edits, show the proposed changes, and surface conflicts before applying updates. |
| `nes-cli validate` | Evaluate the project's applicable configuration, managed artifacts, and quality gates. Report violations, skipped checks, and execution errors with actionable diagnostics and a CI-compatible exit status. |

Design the CLI around these requirements:

- Use explicit versions and declared configuration to reproduce adoption.
- Make installation and synchronization idempotent: repeating an operation with unchanged inputs must not create additional changes.
- Track managed artifacts separately from project-owned content.
- Preserve local customizations and unrelated files; never silently overwrite conflicts.
- Support a preview of installation and synchronization changes before writing.
- Keep validation read-only and support both human-readable and machine-readable results.
- Explain upgrades and compatibility changes through versioned release notes and migration guidance.
- Keep the same policy meaning across local execution and CI.

Decide package distribution, manifests, profiles, adapter formats, and exact flags during implementation. Do not invent a working package-install command before a release exists.

## Contribution and verification workflow

1. Inspect the repository and identify the pillar and standards affected by the task.
2. Explain the intended behavior and distinguish implemented capabilities from proposals.
3. Update the relevant artifacts together so standards, rules, skills, and gates remain consistent.
4. Run the checks supported by the repository and relevant to the change. Add meaningful verification when introducing executable behavior.
5. Review the diff for unrelated changes, broken references, unsupported claims, and accidental overwrites.
6. Report what changed, what was verified, and any remaining limitations.

A contribution is complete when its requirements are clear, its implementation and guidance agree, and its verification is supported by evidence. Until tooling exists, perform and report the relevant manual review without implying automated enforcement.
