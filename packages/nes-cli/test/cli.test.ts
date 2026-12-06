import { execFileSync, spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { expect, test } from 'vitest';
import { engineVersion } from '@nardini/nes-core';
const entry = fileURLToPath(new URL('../dist/index.js', import.meta.url));
test('reports engine version and unresolved Registry', () => {
  const output = execFileSync(process.execPath, [entry, 'version'], { encoding: 'utf8' });
  expect(output).toContain(engineVersion);
  expect(output).toContain('Registry: not resolved');
});
test('explains implemented functionality', () => {
  expect(execFileSync(process.execPath, [entry, '--help'], { encoding: 'utf8' })).toContain('Only help and engine version');
});
test.each(['init', 'install', 'sync', 'validate', 'update', 'list', 'version extra'])('rejects unsupported invocation %s', (command) => {
  const result = spawnSync(process.execPath, [entry, ...command.split(' ')], { encoding: 'utf8' });
  expect(result.status).toBe(1);
  expect(result.stderr).toContain('Unsupported command');
});
