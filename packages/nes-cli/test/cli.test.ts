import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { expect, test } from 'vitest';
import { engineVersion } from '@nardini/nes-core';
const entry = fileURLToPath(new URL('../dist/index.js', import.meta.url));

test.each(['version', '--version'])('reports engine version and unresolved Registry with %s', (argument) => {
  const result = spawnSync(process.execPath, [entry, argument], { encoding: 'utf8' });
  expect(result.status).toBe(0);
  expect(result.stdout).toContain(`NES engine ${engineVersion}`);
  expect(result.stdout).toContain('Registry: not resolved');
  expect(result.stderr).toBe('');
});

test.each(['', '--help', '-h'])('explains implemented functionality with %s', (argument) => {
  const result = spawnSync(process.execPath, [entry, ...(argument ? [argument] : [])], { encoding: 'utf8' });
  expect(result.status).toBe(0);
  expect(result.stdout).toContain('Usage: nes');
  expect(result.stdout).toContain('Planned: apply, install <type> <artifact-id>, and report render.');
  expect(result.stdout).toContain('doctor [options] <domain>');
  expect(result.stderr).toBe('');
});

test.each(['doctor', 'doctor ts', 'validate', 'validate ts', 'plan', 'plan ts', 'requirements show', 'report validate', 'install', 'fix', 'apply', 'skills', 'init', 'sync', 'version extra', '--unknown', 'version --unknown', '--version=extra'])('rejects unsupported invocation %s', (command) => {
  const result = spawnSync(process.execPath, [entry, ...command.split(' ')], { encoding: 'utf8' });
  expect(result.status).toBe(64);
  expect(result.stderr).toContain('error:');
  expect(result.stderr).toContain('Usage: nes');
  expect(result.stdout).toBe('');
});

test('generates subcommand help', () => {
  const result = spawnSync(process.execPath, [entry, 'version', '--help'], { encoding: 'utf8' });
  expect(result.status).toBe(0);
  expect(result.stdout).toContain('Usage: nes version');
  expect(result.stderr).toBe('');
});

test.each([{}, { NO_COLOR: '1' }])('keeps redirected output plain with environment %j', (environment) => {
  for (const args of [['version'], ['--version'], ['--help'], ['--unknown']]) {
    const result = spawnSync(process.execPath, [entry, ...args], {
      encoding: 'utf8',
      env: { ...process.env, FORCE_COLOR: '1', ...environment }
    });
    expect(result.status).toBe(args[0] === '--unknown' ? 64 : 0);
    expect(result.stdout + result.stderr).not.toContain('\u001b[');
  }
});
