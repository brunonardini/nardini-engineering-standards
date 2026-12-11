# Changesets

Run `pnpm changeset` for changes affecting a published package. Select only affected
packages and describe the user-visible change. Canonical pillar content ships in
`@nardini/nes-registry` and requires a Registry changeset. Repository-only guidance
does not require a release unless it changes distributed content.

Packages use independent Semantic Versioning, with no fixed or linked groups.
Changesets propagates internal dependency updates where needed. Versioning creates
package-specific changelogs. Registry-only changes must not release the CLI.

Initial versions are unreleased. Release delivery is disabled by default and uses
npm staging: Changesets plans and packs eligible versions without OIDC, then an
owner-approved isolated job submits prebuilt tarballs. Only the npm maintainer can
approve public availability with 2FA. Do not enable direct publishing or use real
staging as a local test. See `RELEASING.md` for the release checklist, ownership, protected
environments, trusted publishing, manual CI on version PRs, and release
enablement prerequisites.
