import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { appendFile, mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { publishEntries, readPackedRelease } from './release.mjs';

const root = process.cwd();
const pending = (await readdir(resolve(root, '.changeset'))).some(name => name.endsWith('.md') && name !== 'README.md');
assert.equal(pending, false, 'Merge the version PR before preparing a release');
assert.equal(process.env.GITHUB_REPOSITORY, 'brunonardini/nardini-engineering-standards');
assert.match(process.env.GITHUB_SHA ?? '', /^[a-f0-9]{40}$/);
assert.match(process.env.GITHUB_RUN_ID ?? '', /^\d+$/);
const planPath = resolve(root, '.tools/release-plan.json');
const output = resolve(root, '.tools/release-bundle');
await mkdir(resolve(root, '.tools'), { recursive: true });
function changeset(args) {
  const result = spawnSync('pnpm', ['exec', 'changeset', ...args], { stdio: 'inherit' });
  if (result.error) throw result.error;
  assert.equal(result.status, 0, 'Changesets preparation failed');
}
changeset(['publish-plan', '--output', planPath]);
const entries = publishEntries(JSON.parse(await readFile(planPath, 'utf8')));
if (entries.length > 0) {
  // `changeset pack` packs packages in parallel, so build everything first, in dependency order.
  const build = spawnSync('pnpm', ['build'], { stdio: 'inherit' });
  if (build.error) throw build.error;
  assert.equal(build.status, 0, 'Build before packing failed');
  changeset(['pack', '--from-publish-plan', planPath, '--out-dir', output]);
  await writeFile(resolve(output, 'release-context.json'), JSON.stringify({
    repository: process.env.GITHUB_REPOSITORY, sha: process.env.GITHUB_SHA, runId: process.env.GITHUB_RUN_ID
  }, null, 2) + '\n');
  await readPackedRelease(output, process.env);
}
if (process.env.GITHUB_OUTPUT) await appendFile(process.env.GITHUB_OUTPUT, 'has-packages=' + (entries.length > 0) + '\n');
console.log(entries.length + ' eligible package(s) prepared; no publishing credentials used.');
