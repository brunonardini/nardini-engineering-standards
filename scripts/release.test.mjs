import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { mkdtemp, mkdir, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, test } from 'node:test';
import { assertReleaseIdentity, publishEntries, readPackedRelease, stageRelease } from './release.mjs';

const env = {
  NES_PUBLISH_ENABLED: 'true', GITHUB_ACTIONS: 'true', GITHUB_EVENT_NAME: 'workflow_dispatch',
  GITHUB_REPOSITORY: 'brunonardini/nardini-engineering-standards', GITHUB_REF: 'refs/heads/main',
  GITHUB_ACTOR: 'brunonardini', GITHUB_TRIGGERING_ACTOR: 'brunonardini',
  GITHUB_SHA: 'a'.repeat(40), GITHUB_RUN_ID: '123',
  ACTIONS_ID_TOKEN_REQUEST_URL: 'https://example.invalid/oidc', ACTIONS_ID_TOKEN_REQUEST_TOKEN: 'test-only'
};
const temporary = [];
afterEach(async () => {
  await Promise.all(temporary.splice(0).map(path => rm(path, { recursive: true, force: true })));
});
async function fixture(names = ['@nardini/nes-registry']) {
  const directory = await mkdtemp(join(tmpdir(), 'nes-stage-'));
  temporary.push(directory);
  const bundle = join(directory, 'bundle');
  await mkdir(join(bundle, 'packages'), { recursive: true });
  const entries = [];
  for (const name of names) {
    const source = join(directory, name.split('/')[1]);
    await mkdir(join(source, 'package'), { recursive: true });
    await writeFile(join(source, 'package/package.json'), JSON.stringify({ name, version: '0.1.0', scripts: { prepublishOnly: 'exit 99' } }));
    const path = 'packages/' + name.replace('@', '').replace('/', '-') + '-0.1.0.tgz';
    const archive = spawnSync('tar', ['-czf', join(bundle, path), '-C', source, 'package']);
    assert.equal(archive.status, 0);
    const bytes = await readFile(join(bundle, path));
    entries.push({ kind: 'publish', name, version: '0.1.0', access: 'public', tag: 'latest',
      tarball: { path, integrity: 'sha256-' + createHash('sha256').update(bytes).digest('base64') } });
  }
  const plan = { version: 1, plan: entries.map(entry => [entry]) };
  await writeFile(join(bundle, 'publish-plan.json'), JSON.stringify(plan));
  await writeFile(join(bundle, 'release-context.json'), JSON.stringify({ repository: env.GITHUB_REPOSITORY, sha: env.GITHUB_SHA, runId: env.GITHUB_RUN_ID }));
  return { bundle, plan };
}

test('allows only an explicitly enabled owner dispatch from main with OIDC', () => {
  assertReleaseIdentity(env);
  for (const [field, invalid] of Object.entries({
    NES_PUBLISH_ENABLED: 'false', GITHUB_ACTIONS: 'false', GITHUB_EVENT_NAME: 'push',
    GITHUB_REPOSITORY: 'attacker/fork', GITHUB_REF: 'refs/heads/feature',
    GITHUB_ACTOR: 'contributor', GITHUB_TRIGGERING_ACTOR: 'contributor',
    ACTIONS_ID_TOKEN_REQUEST_URL: '', ACTIONS_ID_TOKEN_REQUEST_TOKEN: ''
  })) assert.throws(() => assertReleaseIdentity({ ...env, [field]: invalid }), field);
});

test('stages a Registry-only release without publishing or approving anything', async () => {
  const { bundle } = await fixture(); const commands = [];
  await stageRelease(bundle, env, (command, args) => { commands.push([command, args]); return { status: 0 }; });
  assert.equal(commands.length, 1);
  assert.equal(commands[0][0], 'npm');
  assert.deepEqual(commands[0][1].slice(0, 2), ['stage', 'publish']);
  assert.ok(commands[0][1].includes('--ignore-scripts'));
  assert.ok(commands[0][1].includes('https://registry.npmjs.org'));
});

test('rejects unversioned, prerelease, unexpected, duplicate, or non-public packages', async () => {
  const { plan } = await fixture(); const entry = plan.plan[0][0];
  for (const patch of [{ version: '0.0.0' }, { version: '1.0.0-beta.1' }, { name: '@attacker/package' }, { access: 'restricted' }, { tag: 'other' }]) {
    assert.throws(() => publishEntries({ version: 1, plan: [[{ ...entry, ...patch }]] }));
  }
  assert.throws(() => publishEntries({ version: 2, plan: [] }));
  assert.throws(() => publishEntries({ version: 1, plan: [[entry, entry]] }));
  assert.deepEqual(publishEntries({ version: 1, plan: [] }), []);
});

test('rejects artifact substitution from another commit, repository, or workflow run', async () => {
  const { bundle } = await fixture();
  for (const patch of [{ GITHUB_SHA: 'b'.repeat(40) }, { GITHUB_REPOSITORY: 'attacker/fork' }, { GITHUB_RUN_ID: '456' }]) {
    await assert.rejects(readPackedRelease(bundle, { ...env, ...patch }), /mismatch/);
  }
});

test('checks every tarball before making any npm request', async () => {
  const { bundle, plan } = await fixture(['@nardini/nes-core', '@nardini/nes-cli']);
  await writeFile(join(bundle, plan.plan[1][0].tarball.path), 'tampered');
  let calls = 0;
  await assert.rejects(stageRelease(bundle, env, () => { calls++; return { status: 0 }; }), /integrity mismatch/);
  assert.equal(calls, 0);
});

test('rejects traversal and added npm configuration in the artifact', async () => {
  const { bundle, plan } = await fixture();
  plan.plan[0][0].tarball.path = '../escape.tgz';
  await writeFile(join(bundle, 'publish-plan.json'), JSON.stringify(plan));
  await assert.rejects(readPackedRelease(bundle, env), /tarball path/);
  await writeFile(join(bundle, '.npmrc'), 'registry=https://example.invalid');
  await assert.rejects(readPackedRelease(bundle, env), /Unexpected release artifact files/);
});

test('rejects a symlink replacing a prepared tarball', async () => {
  const { bundle, plan } = await fixture(); const path = join(bundle, plan.plan[0][0].tarball.path);
  await rm(path); await symlink(join(bundle, 'publish-plan.json'), path);
  await assert.rejects(readPackedRelease(bundle, env), /regular file/);
});

test('compares packed metadata with the release plan', async () => {
  const { bundle, plan } = await fixture();
  const path = join(bundle, plan.plan[0][0].tarball.path);
  const source = join(bundle, 'wrong'); await mkdir(join(source, 'package'), { recursive: true });
  await writeFile(join(source, 'package/package.json'), JSON.stringify({ name: '@nardini/nes-cli', version: '0.1.0' }));
  assert.equal(spawnSync('tar', ['-czf', path, '-C', source, 'package']).status, 0);
  await rm(source, { recursive: true });
  plan.plan[0][0].tarball.integrity = 'sha256-' + createHash('sha256').update(await readFile(path)).digest('base64');
  await writeFile(join(bundle, 'publish-plan.json'), JSON.stringify(plan));
  await assert.rejects(readPackedRelease(bundle, env), /name mismatch/);
});

test('stops on a staging failure instead of submitting later packages', async () => {
  const { bundle } = await fixture(['@nardini/nes-core', '@nardini/nes-cli']); let calls = 0;
  await assert.rejects(stageRelease(bundle, env, () => { calls++; return { status: 1 }; }), /Staging failed/);
  assert.equal(calls, 1);
});
