import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { lstat, readFile, readdir, realpath } from 'node:fs/promises';
import { resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export function assertReleaseIdentity(env) {
  assert.equal(env.NES_PUBLISH_ENABLED, 'true', 'Staging is disabled');
  assert.equal(env.GITHUB_ACTIONS, 'true', 'Staging requires GitHub Actions');
  assert.equal(env.GITHUB_EVENT_NAME, 'workflow_dispatch', 'Staging requires manual dispatch');
  assert.equal(env.GITHUB_REPOSITORY, 'brunonardini/nardini-engineering-standards');
  assert.equal(env.GITHUB_REF, 'refs/heads/main', 'Only main may stage packages');
  assert.equal(env.GITHUB_ACTOR, 'brunonardini', 'Only the owner may initiate staging');
  assert.equal(env.GITHUB_TRIGGERING_ACTOR, 'brunonardini', 'Only the owner may rerun staging');
  assert.ok(env.ACTIONS_ID_TOKEN_REQUEST_URL, 'GitHub OIDC permission is required');
  assert.ok(env.ACTIONS_ID_TOKEN_REQUEST_TOKEN, 'GitHub OIDC request token is required');
}

export function publishEntries(plan) {
  assert.equal(plan.version, 1, 'Unsupported Changesets publish-plan format');
  assert.ok(Array.isArray(plan.plan), 'Missing Changesets plan');
  const entries = plan.plan.flat();
  assert.ok(entries.every(entry => entry && typeof entry === 'object'), 'Invalid plan entry');
  const packages = entries.filter(entry => entry.kind === 'publish');
  const seen = new Set();
  for (const entry of packages) {
    assert.ok(['@nardini/nes-core', '@nardini/nes-cli', '@nardini/nes-registry', '@nardini/nes-gates-typescript'].includes(entry.name), 'Unexpected package');
    assert.match(entry.version, /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/, 'Only stable versions are supported');
    assert.notEqual(entry.version, '0.0.0', 'Merge the initial version PR before staging');
    assert.equal(entry.access, 'public');
    assert.equal(entry.tag, 'latest');
    assert.ok(!seen.has(entry.name), 'Duplicate package in release plan');
    seen.add(entry.name);
  }
  return packages;
}

export async function readPackedRelease(directory, env) {
  const root = await realpath(directory);
  assert.deepEqual((await readdir(root)).sort(), ['packages', 'publish-plan.json', 'release-context.json'], 'Unexpected release artifact files');
  for (const file of ['publish-plan.json', 'release-context.json']) {
    assert.ok((await lstat(resolve(root, file))).isFile(), 'Release metadata must be regular files');
  }
  assert.ok((await lstat(resolve(root, 'packages'))).isDirectory(), 'Packages must be a real directory');
  const context = JSON.parse(await readFile(resolve(root, 'release-context.json'), 'utf8'));
  assert.equal(context.repository, env.GITHUB_REPOSITORY, 'Release repository mismatch');
  assert.equal(context.sha, env.GITHUB_SHA, 'Release commit mismatch');
  assert.equal(context.runId, env.GITHUB_RUN_ID, 'Release workflow run mismatch');
  const plan = JSON.parse(await readFile(resolve(root, 'publish-plan.json'), 'utf8'));
  const entries = publishEntries(plan);
  const expectedFiles = entries.map(entry => entry.name.replace('@', '').replace('/', '-') + '-' + entry.version + '.tgz').sort();
  assert.deepEqual((await readdir(resolve(root, 'packages'))).sort(), expectedFiles, 'Unexpected package archives');
  const verified = [];
  for (const entry of entries) {
    const expectedPath = 'packages/' + entry.name.replace('@', '').replace('/', '-') + '-' + entry.version + '.tgz';
    assert.equal(entry.tarball?.path, expectedPath, 'Unexpected tarball path');
    const path = resolve(root, expectedPath);
    assert.ok((await lstat(path)).isFile(), 'Tarball must be a regular file');
    assert.ok((await realpath(path)).startsWith(root + sep), 'Tarball escapes the release directory');
    const bytes = await readFile(path);
    const integrity = 'sha256-' + createHash('sha256').update(bytes).digest('base64');
    assert.equal(entry.tarball.integrity, integrity, 'Tarball integrity mismatch');
    const archive = spawnSync('tar', ['-xOf', path, 'package/package.json'], { encoding: 'utf8', maxBuffer: 1024 * 1024 });
    if (archive.error) throw archive.error;
    assert.equal(archive.status, 0, 'Cannot read packed package metadata');
    const metadata = JSON.parse(archive.stdout);
    assert.equal(metadata.name, entry.name, 'Packed package name mismatch');
    assert.equal(metadata.version, entry.version, 'Packed package version mismatch');
    assert.notEqual(metadata.private, true, 'Private package cannot be staged');
    for (const field of ['dependencies', 'optionalDependencies', 'peerDependencies']) {
      for (const range of Object.values(metadata[field] ?? {})) {
        assert.ok(typeof range === 'string' && !/^(workspace|catalog):/.test(range), 'Unresolved workspace dependency in packed package');
      }
    }
    verified.push({ ...entry, path });
  }
  return verified;
}

export async function stageRelease(directory, env = process.env, run = spawnSync) {
  assertReleaseIdentity(env);
  // Verify every tarball before sending any of them. npm never executes package hooks here.
  const packages = await readPackedRelease(directory, env);
  for (const entry of packages) {
    const result = run('npm', ['stage', 'publish', entry.path, '--access', 'public', '--tag', 'latest', '--ignore-scripts', '--registry', 'https://registry.npmjs.org'], {
      cwd: resolve(directory), stdio: 'inherit', env: { ...env, NPM_CONFIG_PROVENANCE: 'true' }
    });
    if (result.error) throw result.error;
    assert.equal(result.status, 0, 'Staging failed for ' + entry.name + '; inspect npm staging before retrying');
  }
  console.log(packages.length + ' package(s) submitted for the npm owner to review and approve with 2FA.');
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  assert.ok(process.argv[2], 'Pass the prepared release directory');
  await stageRelease(process.argv[2]);
}
