import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readdir, readFile } from 'node:fs/promises';
const json = async path => JSON.parse(await readFile(new URL('../' + path, import.meta.url), 'utf8'));
const root = await json('package.json');
const changesets = await json('.changeset/config.json');
assert.equal(root.private, true);
assert.deepEqual(changesets.fixed, []);
assert.deepEqual(changesets.linked, []);
for (const name of ['nes-cli', 'nes-core', 'nes-registry', 'nes-gates']) {
  const pkg = await json('packages/' + name + '/package.json');
  assert.equal(pkg.type, 'module');
  assert.equal(pkg.license, 'MIT');
  assert.equal(pkg.name, '@nardini/' + name);
  // Packing runs in parallel; a rebuild in prepack races with dependent packages.
  if (name !== 'nes-registry') assert.equal(pkg.scripts?.prepack, 'node ../../scripts/check-dist.mjs', name + ' prepack must not rebuild');
  for (const field of ['dependencies', 'optionalDependencies', 'peerDependencies']) {
    assert.equal(Object.hasOwn(pkg[field] ?? {}, '@nardini/nes-registry'), false, 'Engine must not pin the Registry');
  }
}
const cli = await json('packages/nes-cli/package.json');
assert.equal(cli.dependencies['@nardini/nes-core'], 'workspace:^');
assert.equal(cli.bin.nes, 'dist/index.js');
// Checks are trusted code shipped with the engine; the Registry only distributes data.
assert.equal(cli.dependencies['@nardini/nes-gates'], 'workspace:^');
// Normative specifications are permanent; they must not depend on disposable work items.
const specifications = (await readdir(new URL('../specifications/', import.meta.url))).filter(name => name.endsWith('.md'));
for (const name of specifications) {
  const text = await readFile(new URL('../specifications/' + name, import.meta.url), 'utf8');
  for (const pattern of [/specs\//, /work item/i, /this task/i]) {
    assert.doesNotMatch(text, pattern, 'specifications/' + name + ' must not contain work-item language: ' + pattern);
  }
}
// Work items under specs/ are deleted on completion, so nothing outside them may link to one.
const files = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], { encoding: 'utf8', cwd: new URL('..', import.meta.url) })
  .split('\n').filter(path => path && !path.startsWith('specs/') && path !== 'pnpm-lock.yaml');
for (const path of files) {
  const text = await readFile(new URL('../' + path, import.meta.url), 'utf8').catch(() => '');
  assert.doesNotMatch(text, /specs\/\d{3}-/, path + ' must not reference a disposable work item under specs/');
}
console.log('Repository boundaries and independent release configuration verified.');
