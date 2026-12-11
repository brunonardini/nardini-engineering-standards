import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { validateReport } from '@nardini/nes-core';
import type { DiagnosticReport } from '@nardini/nes-core';

const entry = fileURLToPath(new URL('../dist/index.js', import.meta.url));
const repository = fileURLToPath(new URL('../../../', import.meta.url));
const temporary: string[] = [];
let registry = '';

beforeAll(async () => {
  // Build a Registry from the canonical pillars exactly as the Registry package does.
  const script = new URL('../../nes-registry/scripts/registry.mjs', import.meta.url).href;
  const { buildRegistry } = await import(script) as { buildRegistry: (root: string, destination: string, version: string) => Promise<void> };
  registry = join(mkdtempSync(join(tmpdir(), 'nes-cli-registry-')), 'dist');
  temporary.push(dirname(registry));
  await buildRegistry(repository, registry, '0.0.0-test');
});
afterAll(() => { for (const path of temporary) rmSync(path, { recursive: true, force: true }); });

function project(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), 'nes-cli-project-'));
  temporary.push(root);
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  }
  return root;
}
const nes = (cwd: string, ...args: string[]) => spawnSync(process.execPath, [entry, ...args], { cwd, encoding: 'utf8' });
const json = (value: unknown): string => JSON.stringify(value, null, 2) + '\n';
const options = { strict: true, noUncheckedIndexedAccess: true, exactOptionalPropertyTypes: true, noImplicitOverride: true,
  noFallthroughCasesInSwitch: true, noImplicitReturns: true, verbatimModuleSyntax: true, module: 'NodeNext', moduleResolution: 'NodeNext' };
const conforming = (): Record<string, string> => ({
  'package.json': json({ name: 'fixture', scripts: { lint: 'eslint . --max-warnings 0' }, devDependencies: { 'typescript-eslint': '8.74.0' } }),
  'eslint.config.js': "import tseslint from 'typescript-eslint';\nexport default [...tseslint.configs.recommended, { rules: { 'tsdoc/syntax': 'error' } }];\n",
  'tsconfig.json': json({ compilerOptions: options }),
  'src/index.ts': '/** Display name; falls back to the e-mail address. */\nexport const label = (name?: string): string => name ?? "e-mail";\n'
});

describe('nes doctor and nes validate', () => {
  it('diagnoses in text without changing the project', () => {
    const files = conforming();
    const root = project(files);
    const result = nes(root, 'doctor', 'ts', '--registry', registry);
    expect(result.status).toBe(0);
    expect(result.stdout).toContain('NES doctor: typescript 1.0.0');
    expect(result.stdout).toContain('Mandatory compliance: compliant');
    expect(result.stdout).toMatch(/PASS\s+TS-CMP-001/);
    expect(result.stdout + result.stderr).not.toContain('\u001b[');
    expect(readdirSync(root, { recursive: true }).map(String).sort()).toEqual(['eslint.config.js', 'package.json', 'src', 'src/index.ts', 'tsconfig.json']);
    for (const [path, content] of Object.entries(files)) expect(readFileSync(join(root, path), 'utf8')).toBe(content);
  });
  it('writes a valid JSON report only to --output', () => {
    const root = project(conforming());
    const output = join(dirname(registry), 'report.json');
    const result = nes(root, 'doctor', 'typescript', '--registry', registry, '--format', 'json', '--output', output, '--category', 'compiler');
    expect(result.status).toBe(0);
    expect(result.stdout).toBe('');
    const report = JSON.parse(readFileSync(output, 'utf8')) as DiagnosticReport;
    expect(report.requirements.map(r => r.id)).toEqual(['TS-CMP-001', 'TS-CMP-002', 'TS-CMP-003', 'TS-CMP-004']);
    expect(validateReport(report).valid).toBe(true);
    expect(readdirSync(root, { recursive: true }).map(String)).not.toContain('report.json');
  });
  it('maps compliance to enforcement exit codes', () => {
    expect(nes(project(conforming()), 'validate', 'ts', '--registry', registry).status).toBe(0);
    const failing = nes(project({ ...conforming(), 'tsconfig.json': json({ compilerOptions: { ...options, strict: false } }) }), 'validate', 'ts', '--registry', registry);
    expect(failing.status).toBe(2);
    expect(failing.stdout).toMatch(/FAIL\s+TS-CMP-001/);
    expect(nes(project({ ...conforming(), 'tsconfig.json': json({ extends: '@missing/base' }) }), 'validate', 'ts', '--registry', registry).status).toBe(3);
    const warning = nes(project({ ...conforming(), 'tsconfig.json': json({ compilerOptions: { ...options, noImplicitReturns: false } }) }), 'validate', 'ts', '--registry', registry);
    expect(warning.status).toBe(0);
    expect(warning.stdout).toMatch(/WARN\s+TS-CMP-004/);
  });
  it('reports usage and operational errors with distinct exit codes', () => {
    const root = project(conforming());
    const category = nes(root, 'doctor', 'ts', '--registry', registry, '--category', 'nope');
    expect(category.status).toBe(64);
    expect(category.stderr).toContain('Unknown category: nope');
    expect(nes(root, 'doctor', 'rust', '--registry', registry).status).toBe(64);
    expect(nes(root, 'doctor', 'ts', '--registry', registry, '--format', 'yaml').status).toBe(64);
    const missing = nes(root, 'doctor', 'ts', '--registry', join(root, 'missing'));
    expect(missing.status).toBe(1);
    expect(missing.stderr).toContain('No Registry manifest');
  });
});

describe('nes requirements', () => {
  it('lists and shows canonical requirements with semantic guidance', () => {
    const root = project({});
    const list = nes(root, 'requirements', 'list', 'ts', '--registry', registry, '--category', 'linting');
    expect(list.stdout.trim().split('\n').map(line => line.split(' ')[0])).toEqual(['TS-LNT-001', 'TS-LNT-002', 'TS-LNT-003', 'TS-LNT-004']);
    const show = nes(root, 'requirements', 'show', 'TS-DOC-004', '--registry', registry, '--format', 'json');
    const [requirement] = JSON.parse(show.stdout) as { assessment: { strategies: { type: string; guidance?: string[] }[] } }[];
    expect(requirement!.assessment.strategies.find(s => s.type === 'semantic')?.guidance?.length).toBeGreaterThan(0);
    expect(nes(root, 'requirements', 'show', 'TS-XXX-999', '--registry', registry).status).toBe(64);
  });
});

describe('nes report validate', () => {
  it('validates original and derived reports against their source', () => {
    const root = project(conforming());
    const directory = dirname(registry);
    const original = join(directory, 'original.json');
    expect(nes(root, 'doctor', 'ts', '--registry', registry, '--format', 'json', '--output', original).status).toBe(0);
    expect(nes(root, 'report', 'validate', original, '--registry', registry).status).toBe(0);
    const report = JSON.parse(readFileSync(original, 'utf8')) as DiagnosticReport;
    const derived = { ...report, id: report.id + '-derived', derivedFrom: report.id, limitations: [...report.limitations, { code: 'SNAPSHOT_UNVERIFIED', message: 'Snapshot consistency was not verified.' }] };
    const derivedPath = join(directory, 'derived.json');
    writeFileSync(derivedPath, JSON.stringify(derived));
    const valid = nes(root, 'report', 'validate', derivedPath, '--original', original, '--registry', registry);
    expect(valid.status).toBe(0);
    expect(valid.stdout).toContain('Report is valid.');
    derived.assessments = derived.assessments.slice(1);
    writeFileSync(derivedPath, JSON.stringify(derived));
    const invalid = nes(root, 'report', 'validate', derivedPath, '--original', original, '--registry', registry);
    expect(invalid.status).toBe(1);
    expect(invalid.stdout).toContain('SOURCE_CHANGED');
  });
});
