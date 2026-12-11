// Exercise prebuilt packages on the running Node.js version, without pnpm or the
// TypeScript toolchain, to verify the minimum runtime declared by published engines.
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const read = async path => readFile(new URL(path, root), 'utf8');
const core = await import(new URL('packages/nes-core/dist/index.js', root).href);
const corePackage = JSON.parse(await read('packages/nes-core/package.json'));
assert.equal(core.engineVersion, corePackage.version);

const requirements = ['syntax.yaml', 'semantic.yaml'].map(async name => {
  const parsed = core.parseContractYaml(await read('packages/nes-core/test/fixtures/' + name));
  assert.ok(parsed.valid, name);
  return parsed.value;
});
const report = core.parseContractJson(await read('packages/nes-core/test/fixtures/report.json'));
assert.ok(report.valid);
const validation = core.validateReport(report.value, { requirements: await Promise.all(requirements) });
assert.deepEqual(validation.diagnostics, []);

const cli = new URL('packages/nes-cli/dist/index.js', root);
const version = spawnSync(process.execPath, [cli.pathname, 'version'], { encoding: 'utf8' });
assert.equal(version.status, 0, version.stderr);
assert.match(version.stdout, new RegExp('NES engine ' + core.engineVersion.replaceAll('.', '\\.')));
const usage = spawnSync(process.execPath, [cli.pathname, '--unknown'], { encoding: 'utf8' });
assert.equal(usage.status, 64, usage.stderr);
// The TypeScript gates (compiler and TSDoc parser) must also run on the minimum runtime.
const registry = new URL('packages/nes-registry/dist', root).pathname;
const doctor = spawnSync(process.execPath, [cli.pathname, 'doctor', 'typescript', '--registry', registry, '--format', 'json'], { cwd: root, encoding: 'utf8' });
assert.equal(doctor.status, 0, doctor.stderr);
assert.deepEqual(core.validateReport(JSON.parse(doctor.stdout)).diagnostics, []);

console.log('Prebuilt packages verified on Node.js ' + process.version + '.');
