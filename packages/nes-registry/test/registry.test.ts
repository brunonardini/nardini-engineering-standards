import { mkdtemp, mkdir, readFile, rm, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, test } from 'vitest';
import { buildRegistry, collect, pillars, validateRegistry } from '../scripts/registry.mjs';
const temporary: string[] = [];
afterEach(async () => { await Promise.all(temporary.splice(0).map(path => rm(path, { recursive: true, force: true }))); });
async function fixture() {
  const root = await mkdtemp(join(tmpdir(), 'nes-registry-'));
  temporary.push(root);
  for (const pillar of pillars) await mkdir(join(root, pillar));
  await writeFile(join(root, 'LICENSE'), 'MIT');
  await writeFile(join(root, 'standards/example.md'), 'canonical content');
  return root;
}
test('builds deterministic bytes and removes stale output', async () => {
  const root = await fixture(); const out = join(root, 'dist');
  await buildRegistry(root, out, '0.1.0');
  const before = await readFile(join(out, 'manifest.json'));
  await writeFile(join(out, 'stale.txt'), 'stale');
  await buildRegistry(root, out, '0.1.0');
  expect(await readFile(join(out, 'manifest.json'))).toEqual(before);
  await validateRegistry(root, out, '0.1.0');
});
test('detects canonical changes and distribution tampering', async () => {
  const root = await fixture(); const out = join(root, 'dist');
  await buildRegistry(root, out, '0.1.0');
  await writeFile(join(root, 'standards/example.md'), 'updated');
  await expect(validateRegistry(root, out, '0.1.0')).rejects.toThrow('Registry drift');
  await buildRegistry(root, out, '0.1.0');
  await writeFile(join(out, 'artifacts/standards/example.md'), 'tampered');
  await expect(validateRegistry(root, out, '0.1.0')).rejects.toThrow('Registry drift');
  await buildRegistry(root, out, '0.1.0');
  await writeFile(join(out, 'unexpected.txt'), 'extra');
  await expect(validateRegistry(root, out, '0.1.0')).rejects.toThrow('Unexpected Registry files: unexpected.txt');
  await rm(join(out, 'artifacts/standards/example.md'));
  await expect(validateRegistry(root, out, '0.1.0')).rejects.toThrow('Missing Registry files: artifacts/standards/example.md');
});
test('rejects links to external content', async () => {
  const root = await fixture();
  await symlink(join(root, 'LICENSE'), join(root, 'standards/link'));
  await expect(collect(root)).rejects.toThrow('Symlinks');
});
test('rejects a symbolic pillar root', async () => {
  const root = await fixture();
  await rm(join(root, 'standards'), { recursive: true });
  await symlink(join(root, 'rules'), join(root, 'standards'), 'dir');
  await expect(collect(root)).rejects.toThrow('Pillars must be real directories');
});
