# Releasing NES packages

This guide has three parts:

1. **[Release checklist](#release-checklist)**: what to click on GitHub and npm,
   step by step. Follow it on every release.
2. **[Adding a new package](#adding-a-new-package)**: one-time setup before a
   new package's first release.
3. **[Technical reference](#technical-reference)**: how the automation works.

Nothing is ever published automatically. A version reaches npm only after:

- the GitHub owner (`brunonardini`) starts the release and approves the `npm`
  environment;
- the npm owner (`megatroom`) approves each package with 2FA.

---

## Release checklist

### Before you start

- [ ] Every change you want to release is merged into `main` with its changeset.
- [ ] You are logged in to GitHub as `brunonardini`.
- [ ] You can log in to [npmjs.com](https://www.npmjs.com/) as `megatroom` with 2FA.

### Step 1: Review and merge the version pull request

After changes with changesets reach `main`, a bot opens (or updates) a pull
request named **Release NES packages**. It sets the new versions and changelogs.

1. On GitHub, open **Pull requests** → **Release NES packages**.
   - No such pull request? Nothing is waiting to be versioned: skip to
     [Step 2](#step-2-start-the-release).
2. In **Files changed**, check the new versions in each `package.json` and the
   entries in each `CHANGELOG.md`.
3. Run CI on it. Pull requests opened by the bot do not run CI by themselves.
   1. Open **Actions** → **CI** (left sidebar).
   2. Click **Run workflow** (green button, right).
   3. In **Use workflow from**, choose the branch **`changeset-release/main`**.
   4. Click **Run workflow**.
   5. Wait until the run finishes with a green check.
4. Back in the pull request, click **Merge**.

Merging **does not publish anything**. It only records the versions on `main`.

### Step 2: Start the release

1. Open **Actions** → **Release** (left sidebar).
2. Click **Run workflow** (green button, right).
3. In **Use workflow from**, keep **Branch: `main`**.
4. **Check the box "Stage eligible versions for the owner's npm approval".**
   Without it, the release does nothing.
5. Click **Run workflow**.
6. After a few seconds, a new run named **Release** appears at the top of the
   list. Open it.

The run shows three jobs:

| Job | Expected |
| --- | --- |
| `version` | **Skipped**. It runs only on pushes to `main`. |
| `prepare` | Validates, builds and packs the packages (a few minutes). |
| `publish` | Waits for your approval (Step 4). |

### Step 3: Check what will be released

1. When `prepare` finishes with a green check, click the **`prepare`** job.
2. Expand the step **Plan and pack eligible versions without publishing
   credentials**.
3. Find the list after **"These packages will be published as they were not
   found in the registry:"**.
4. Confirm it matches the versions from Step 1, for example:

   ```text
   @nardini/nes-cli@0.3.0
   @nardini/nes-core@0.3.0
   @nardini/nes-gates@0.1.0
   @nardini/nes-registry@0.2.0
   ```

- **The step ends with "0 eligible package(s) prepared"?** Every version is
  already on npm, so there is nothing to release and `publish` is skipped. You
  are done.
- **The list is wrong, or `prepare` failed?** Do not continue. See
  [If something goes wrong](#if-something-goes-wrong).

### Step 4: Approve the release on GitHub

1. Go back to the run summary. A yellow banner says the `publish` job is
   **waiting for review**.
2. Click **Review deployments**.
3. Check **`npm`**.
4. Click **Approve and deploy**.
5. Wait for `publish` to finish with a green check. Its last log line says:

   ```text
   4 package(s) submitted for the npm owner to review and approve with 2FA.
   ```

The packages are now **staged** on npm. They are not public yet.

### Step 5: Approve the packages on npm

1. Log in to [npmjs.com](https://www.npmjs.com/) as **`megatroom`**.
2. Open each package's staged version and **approve it with 2FA**, **in this
   order**:

   | Order | Package | Why this position |
   | --- | --- | --- |
   | 1 | `@nardini/nes-core` | Every engine package depends on it. |
   | 2 | `@nardini/nes-gates` | Depends on `nes-core`. |
   | 3 | `@nardini/nes-cli` | Depends on `nes-core` and `nes-gates`. |
   | 4 | `@nardini/nes-registry` | Independent; any position works, last keeps it simple. |

   Approve only the packages that were staged in this run. The rule behind the
   order: **approve dependencies before the packages that use them**. That way
   nobody installs a CLI whose dependencies are not public yet.

npm's screens change over time. If a label differs from this guide, look for the
package's staged versions and the approve action, then update this guide.

### Step 6: Confirm the release

In a terminal:

```bash
npm view @nardini/nes-core dist-tags
```

```bash
npm view @nardini/nes-gates dist-tags
```

```bash
npm view @nardini/nes-cli dist-tags
```

```bash
npm view @nardini/nes-registry dist-tags
```

Each `latest` must show the new version. The release is complete.

### If something goes wrong

| Situation | What to do |
| --- | --- |
| `prepare` and `publish` were **skipped** | You did not check the box in Step 2, or the run came from a push instead of **Run workflow**. Start again at Step 2. |
| `prepare` failed | Open the failed step and read its last lines. Nothing was sent to npm. Fix the cause in a pull request, merge it, then start again at Step 2. |
| `prepare` says changesets are pending | The version pull request was not merged. Do Step 1 first. |
| The list in Step 3 is wrong | Do not approve. Cancel the run (**Cancel workflow**) and investigate. |
| `publish` failed after staging some packages | Earlier packages stay staged; nothing is rolled back. On npm, check which versions are staged. Then use **Re-run failed jobs** on the same run within one day: the job reuses the same prepared files. |
| More than a day passed after `prepare` | The prepared files expired. Start again at Step 2. |
| npm refuses a package that has never been published | It needs the [one-time setup](#adding-a-new-package). |

---

## Adding a new package

Do this once, before a new package's first release. npm only accepts automated
staging for a package that already exists and has a trusted publisher.

### 1. Allow the package in the repository

In a pull request:

- add the package name to the allowlist in `scripts/release.mjs`
  (`publishEntries`);
- add the package directory to the list in `scripts/validate-repository.mjs`;
- add a changeset that releases it.

Merge the pull request.

### 2. Create the package on npm

npm creates a package on its first stage. Stage version `0.0.0` from your
machine, with the pinned Node.js:

```bash
nvm use
```

```bash
pnpm install --frozen-lockfile
```

```bash
pnpm build
```

```bash
cd packages/<package-directory>
```

Set the version to `0.0.0` temporarily, if it is not already:

```bash
npm pkg set version=0.0.0
```

Pack with pnpm, which rewrites `workspace:` and `catalog:` ranges:

```bash
pnpm pack --pack-destination /tmp/nes-stage
```

Inspect the files and `package.json`. There must be no `workspace:` or
`catalog:` ranges:

```bash
tar -tzf /tmp/nes-stage/<tarball>.tgz
```

```bash
tar -xzOf /tmp/nes-stage/<tarball>.tgz package/package.json
```

Log in and stage:

```bash
npm login
```

```bash
npm stage publish /tmp/nes-stage/<tarball>.tgz --access public --ignore-scripts
```

Undo the version change. Never commit it:

```bash
git checkout -- package.json
```

Then approve the `0.0.0` stage on npm with 2FA.

Rules learned the hard way:

- **Never stage `0.0.0-stage`.** npm reserves that version for the placeholder it
  creates automatically with the first stage, and refuses it.
- **Never stage the version you intend to release.** The release workflow would
  skip it as already published, and it would lack CI provenance.
- `0.0.0` may not install, because its internal dependency ranges can point to
  versions not yet published. It only reserves the name.

### 3. Configure the trusted publisher

On npm, in the package's settings, add a trusted publisher:

| Field | Value |
| --- | --- |
| Publisher | **GitHub Actions** |
| Organization or user | `brunonardini` |
| Repository | `nardini-engineering-standards` |
| Workflow filename | `release.yml` |
| Environment name | `npm` |

Also set:

- **staging only**: no direct publishing;
- no dist-tag permissions;
- 2FA required;
- traditional publishing tokens disallowed.

Compare with an existing package, such as `@nardini/nes-core`.

npm expires a trusted publisher that is not used within two days. Configure it
right before you run the [release checklist](#release-checklist).

---

## Technical reference

### Packages

Each package has its own SemVer version and `CHANGELOG.md`. Changesets `fixed`
and `linked` groups stay empty.

| Package | Contents | Released when |
| --- | --- | --- |
| `@nardini/nes-core` | Engine, contracts and validators | Protocol or engine behavior changes |
| `@nardini/nes-gates` | Trusted checks, one subpath per domain | Check behavior changes |
| `@nardini/nes-cli` | The `nes` executable | CLI behavior changes, or an updated dependency it ships |
| `@nardini/nes-registry` | Standards, rules, skills and quality-gate definitions | Pillar content changes |

Dependencies:

- `nes-cli` depends on `nes-core` and `nes-gates`.
- `nes-gates` depends on `nes-core`.
- No engine package depends on `nes-registry`, so a Registry-only release never
  releases the CLI.
- Internal dependency ranges get a patch bump when a dependency is released
  (`updateInternalDependencies: "patch"`).

### Overall flow

```mermaid
flowchart TD
  A[Feature PR with changeset] -->|CI| B[Merge to main]
  B --> C[Release: version job]
  C -->|pending changesets| D[Version PR 'Release NES packages']
  D -->|manual CI run| E[Merge version PR]
  E --> F[Owner runs Release with publish checked]
  F --> G[prepare: validate, build, plan, pack, upload]
  G -->|packages found| H[Owner approves the npm environment]
  H --> I[publish: verify, npm stage publish]
  I --> J[npm owner approves each package with 2FA]
  J --> K[Versions public on npm]
```

### Recording release intent

Every pull request that changes a published package includes a changeset,
created with `pnpm changeset`.

- Changes under `standards/`, `rules/`, `skills/` or `quality-gates/` require a
  `@nardini/nes-registry` changeset. CI enforces this on pull requests with
  `scripts/check-changesets.mjs`.
- Protocol and engine changes release `nes-core`.
- Check changes release `nes-gates`, and the CLI that ships them.
- A package README ships in that package's tarball, so changing it releases
  the package.
- Repository-only changes, such as this guide, workflows, scripts or the root
  documentation, need no release.

### CI workflow

`.github/workflows/ci.yml` runs on pull requests, on pushes to `main` and on
manual dispatch, with read-only permissions. It runs, in order:

1. frozen install;
2. `validate:contracts`, `lint`, `typecheck`, `test` and `test:scripts`;
3. `build`;
4. `validate:registry`, `validate:repository` and `validate:self`;
5. the Registry changeset check, on pull requests only;
6. a smoke test of the prebuilt packages on Node.js 24.

### Release workflow

`.github/workflows/release.yml` has three jobs. Only one ever runs per trigger.

**`version`** runs on every push to `main`.

- Permissions: `contents: write` and `pull-requests: write`; no npm or OIDC
  access.
- It validates the repository, then `scripts/pending-changesets.mjs` detects
  pending changesets.
- If there are any, `changesets/action/version` runs `pnpm version-packages` and
  opens or updates the **Release NES packages** pull request.
- GitHub must allow Actions to create pull requests.
- Pull requests created with `GITHUB_TOKEN` do not trigger CI, which is why the
  checklist runs CI manually.

**`prepare`** runs only on a manual dispatch with `publish` checked.

- Conditions: `NES_PUBLISH_ENABLED=true`, ref `main`, this repository, and
  `brunonardini` as both actor and triggering actor.
- Permissions: `contents: read`; no OIDC. It restores no caches.
- It validates and builds, then runs `pnpm release:prepare`
  (`scripts/prepare-release.mjs`), which:
  1. fails if changesets are still pending;
  2. checks the repository, commit SHA and run ID;
  3. runs `changeset publish-plan` to find versions not yet on npm;
  4. validates the plan: allowlisted names, stable `x.y.z` versions, no `0.0.0`,
     public access, `latest` tag, no duplicates. Prereleases and other dist-tags
     are not supported; they need a separately reviewed policy;
  5. builds the workspace once, in dependency order;
  6. runs `changeset pack`, which packs every package **in parallel**;
  7. writes `release-context.json` with repository, commit and run ID, then
     verifies the bundle.
- The bundle is uploaded as artifact `npm-stage-<sha>`, kept for one day.

Because packing is parallel, engine packages' `prepack` script
(`scripts/check-dist.mjs`) only refuses to pack a package without `dist/`. A
rebuild there would delete `dist/` while a dependent package compiles against
it. `validate:repository` enforces this.

**`publish`** runs only if `prepare` produced packages, under the same
conditions.

- It uses the protected `npm` environment, so the owner must approve it.
- It is the only job with `id-token: write`.
- It runs on a fresh runner with a sparse checkout of `scripts/` and
  `.node-version`. It installs no dependencies, builds nothing and runs no tests.
  It only needs Node.js, npm and the system `tar`, which GitHub-hosted Ubuntu
  runners provide.
- It downloads the exact artifact from the same run, then `scripts/release.mjs`:
  1. re-checks the release identity: enable switch, GitHub Actions, manual
     dispatch, repository, `main`, owner actors, OIDC;
  2. verifies every tarball **before sending any**:
     - the expected file set, with regular files only and no path escapes;
     - repository, commit and run ID;
     - tarball names and SHA-256 integrity;
     - packed name and version against the plan;
     - no private packages and no unresolved `workspace:` or `catalog:` ranges;
  3. runs `npm stage publish <tarball> --access public --tag latest
     --ignore-scripts` for each package, with provenance, authenticated by npm
     trusted publishing (OIDC).

Staging creates no GitHub release and no Git tag, because those would imply
public availability before npm approval. OIDC cannot approve stages; only the
npm owner can, with 2FA.

### Security model

- **Separate jobs:** validation, versioning, packing and staging run as separate
  jobs with separate permissions. Fork pull requests never see release
  credentials.
- **No long-lived tokens:** no npm token exists. Trusted publishing allows
  staging only.
- **Pinned Actions:** every Action is pinned to a full commit SHA, and checkout
  never persists Git credentials.
- **Exact artifact:** only the artifact from the same commit and run is trusted.
  npm lifecycle scripts never run during staging.
- **Defense in depth:** `NES_PUBLISH_ENABLED` is an enablement switch, not an
  authorization boundary. Actor checks, the protected environment, protected
  `main`, npm permissions and the final 2FA approval work together.
- **Administrators:** a repository administrator can change workflows and
  policies, so never grant administrative access to anyone who should not
  control releases.

### One-time repository settings

These live outside the code, and the workflow files cannot create them:

1. **GitHub environment `npm`:**
   - `brunonardini` as the only required reviewer;
   - `main` as the only allowed branch;
   - no administrator bypass;
   - self-review prevention off, so the owner can approve their own runs.
2. **Repository Actions variable** `NES_PUBLISH_ENABLED=true`. Never add an
   `NPM_TOKEN`.
3. **Branch protection:** protect `main` with pull requests and CI.
4. **npm:**
   - ownership of the `@nardini` scope and of each package;
   - a trusted publisher per package
     ([Adding a new package](#adding-a-new-package)).

npm staging requires npm 11.15.0 or later. The pinned Node.js ships a compatible
npm.

### Local commands

| Command | Use |
| --- | --- |
| `pnpm changeset` | Record release intent in a feature branch. |
| `pnpm version-packages` | Apply versions and changelogs locally; writes files. Normally run by CI. |
| `pnpm test:scripts` | Test the release guards without contacting npm. |
| `pnpm release:prepare` | CI only: requires GitHub Actions variables. |
| `pnpm release` | CI only: refuses to run outside the gated `publish` job. |

Never stage, approve or publish packages to test a change locally.
