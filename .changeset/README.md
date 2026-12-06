# Changesets

Run `pnpm changeset` for changes affecting a published package. Select only affected
packages and describe the user-visible change. Canonical pillar content ships in
`@nardini/nes-registry` and requires a Registry changeset. Repository-only guidance
does not require a release unless it changes distributed content.

Packages use independent Semantic Versioning, with no fixed or linked groups.
Changesets propagates internal dependency updates where needed. Versioning creates
package-specific changelogs. Registry-only changes must not release the CLI.

Initial versions are unreleased. Publication is disabled; see the root README
for naming, ownership, trusted publishing, and release enablement prerequisites.
