import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
const json = async path => JSON.parse(await readFile(new URL('../' + path, import.meta.url), 'utf8'));
const root = await json('package.json');
const changesets = await json('.changeset/config.json');
assert.equal(root.private, true);
assert.deepEqual(changesets.fixed, []);
assert.deepEqual(changesets.linked, []);
for (const name of ['nes-cli', 'nes-core', 'nes-registry']) {
  const pkg = await json('packages/' + name + '/package.json');
  assert.equal(pkg.type, 'module');
  assert.equal(pkg.license, 'MIT');
  assert.equal(pkg.name, '@nardini/' + name);
  for (const field of ['dependencies', 'optionalDependencies', 'peerDependencies']) {
    assert.equal(Object.hasOwn(pkg[field] ?? {}, '@nardini/nes-registry'), false, 'Engine must not pin the Registry');
  }
}
const cli = await json('packages/nes-cli/package.json');
assert.equal(cli.dependencies['@nardini/nes-core'], 'workspace:^');
assert.equal(cli.bin.nes, 'dist/index.js');
console.log('Repository boundaries and independent release configuration verified.');
