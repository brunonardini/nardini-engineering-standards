# Engineering Quality Gates

Deterministic checks must define standard references, inputs, prerequisites, pinned tooling, invocation, pass/fail criteria, exit codes, and remediation. Distinguish blocking failures, advisory findings, execution errors, skipped checks, and human review. Validation is read-only by default; repairs must be explicit. Exceptions need an owner, justification, scope, and review date or expiry.

Domains: [TypeScript](typescript/README.md).

This directory is canonical. Registry packaging copies its bytes into generated
output; never edit generated Registry content. Published content changes require
a Registry changeset. Repository development instructions live in ../AGENTS.md.
