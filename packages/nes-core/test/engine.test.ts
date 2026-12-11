import { createHash } from 'node:crypto';
import { mkdtempSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { loadRegistry, RegistryError, resolveDomain, runDoctor, scanProject, UsageError, validateReport } from '../src/index.js';
import type { Check, GatePack, LoadedRegistry } from '../src/index.js';

const fixture = (name: string): string => readFileSync(new URL('fixtures/' + name, import.meta.url), 'utf8');
const temporary: string[] = [];
afterEach(() => { for (const path of temporary.splice(0)) rmSync(path, { recursive: true, force: true }); });

function tree(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), 'nes-engine-'));
  temporary.push(root);
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  }
  return root;
}

/** The fixture domain: TS-DOC-001 (deterministic) and TS-DOC-002 (heuristic + semantic). */
const artifacts = (): Record<string, string> => ({
  'standards/typescript/catalog.yaml': fixture('catalog.yaml'),
  'standards/typescript/requirements/documentation/tsdoc-syntax.yaml': fixture('syntax.yaml'),
  'standards/typescript/requirements/documentation/semantic-value.yaml': fixture('semantic.yaml'),
  'standards/typescript/documentation.md': '# Documentation\n'
});
const memoryRegistry = (): LoadedRegistry => ({ version: '1.0.0', artifacts: new Map(Object.entries(artifacts())) });

function registryDirectory(files = artifacts()): string {
  const manifest = { version: '1.0.0', artifacts: Object.entries(files).map(([path, text]) => ({ path, sha256: createHash('sha256').update(text).digest('hex') })) };
  return tree({ 'manifest.json': JSON.stringify(manifest), ...Object.fromEntries(Object.entries(files).map(([path, text]) => ['artifacts/' + path, text])) });
}

const passing: Check = { version: '1.0.0', run: () => ({ status: 'PASS', findings: [], evidence: [{ type: 'execution', description: 'Checked.' }], coverage: { status: 'complete', unit: 'file', discovered: 1, evaluated: 1, excluded: 0 } }) };
const candidates: Check = { version: '1.0.0', run: () => ({ status: 'REVIEW_REQUIRED', findings: [], evidence: [{ type: 'execution', description: 'Scanned.' }], coverage: { status: 'complete' }, limitations: [{ code: 'SEMANTIC_REVIEW_REQUIRED', message: 'Verify semantically.' }] }) };
const gates = (overrides: Partial<GatePack['checks']> = {}, applicable = true): GatePack => ({
  checks: { 'typescript.documentation.syntax': passing, 'typescript.documentation.redundancy': candidates, ...overrides } as GatePack['checks'],
  conditions: { 'project.has-typescript': () => applicable ? { applicability: 'applicable', evidence: [] } : { applicability: 'not_applicable', evidence: [{ type: 'configuration', description: 'No TypeScript.' }] } }
});
async function doctor(pack: GatePack, categories?: string[]) {
  const domain = resolveDomain(memoryRegistry(), 'ts');
  return runDoctor({ project: await scanProject(tree({ 'a.ts': '' })), domain, gates: pack, engineVersion: '1.0.0', ...(categories ? { categories } : {}) });
}
const statuses = (report: Awaited<ReturnType<typeof doctor>>): string[] => report.assessments.map(a => a.requirementId + ':' + a.strategyId + ':' + a.status);

describe('project snapshot', () => {
  it('lists project files only, honoring .gitignore at every level', async () => {
    const root = tree({
      '.gitignore': 'dist/\n*.log\n', 'src/a.ts': 'a', 'dist/a.js': 'x', 'debug.log': 'x', 'node_modules/p/index.js': 'x',
      'packages/p/.gitignore': 'generated/\n', 'packages/p/generated/b.ts': 'x', 'packages/p/src/b.ts': 'b', '.git/config': 'x'
    });
    symlinkSync(join(root, 'src/a.ts'), join(root, 'src/link.ts'));
    const project = await scanProject(root);
    expect(project.files).toEqual(['.gitignore', 'packages/p/.gitignore', 'packages/p/src/b.ts', 'src/a.ts']);
    expect(project.read('src/a.ts')).toBe('a');
    expect(project.read('src/link.ts')).toBeUndefined();
    expect(project.read('../outside')).toBeUndefined();
  });
});

describe('registry loading', () => {
  it('loads and verifies a Registry directory', async () => {
    const registry = await loadRegistry(registryDirectory());
    expect(registry.version).toBe('1.0.0');
    expect(resolveDomain(registry, 'typescript').requirements.map(r => r.id)).toEqual(['TS-DOC-001', 'TS-DOC-002']);
  });
  it('rejects tampered, missing, unsafe and malformed content', async () => {
    const tampered = registryDirectory();
    writeFileSync(join(tampered, 'artifacts/standards/typescript/catalog.yaml'), 'changed');
    await expect(loadRegistry(tampered)).rejects.toThrow('Registry integrity mismatch');
    const missing = registryDirectory();
    rmSync(join(missing, 'artifacts/standards/typescript/documentation.md'));
    await expect(loadRegistry(missing)).rejects.toThrow('Missing Registry artifact');
    const unsafe = tree({ 'manifest.json': JSON.stringify({ version: '1.0.0', artifacts: [{ path: '../escape', sha256: 'x' }] }) });
    await expect(loadRegistry(unsafe)).rejects.toThrow(RegistryError);
    await expect(loadRegistry(tree({ 'manifest.json': '{' }))).rejects.toThrow('Malformed Registry manifest');
    await expect(loadRegistry(tree({}))).rejects.toThrow('No Registry manifest');
  });
  it('resolves aliases and reports unknown domains and invalid catalogs', () => {
    expect(resolveDomain(memoryRegistry(), 'ts').id).toBe('typescript');
    expect(() => resolveDomain(memoryRegistry(), 'rust')).toThrow(UsageError);
    const broken = memoryRegistry();
    (broken.artifacts as Map<string, string>).delete('standards/typescript/documentation.md');
    expect(() => resolveDomain(broken, 'ts')).toThrow('MISSING_REFERENCE');
  });
});

describe('doctor', () => {
  it('produces a valid report with checks, candidates and pending semantic review', async () => {
    const report = await doctor(gates());
    expect(statuses(report)).toEqual(['TS-DOC-001:syntax:PASS', 'TS-DOC-002:redundancy-detection:REVIEW_REQUIRED', 'TS-DOC-002:semantic-review:NOT_EVALUATED']);
    expect(report.summary.compliance).toBe('undetermined');
    expect(report.limitations.map(l => l.code)).toEqual(['CANDIDATE_REVIEW_REQUIRED', 'SEMANTIC_REVIEW_REQUIRED']);
    expect(validateReport(report).valid).toBe(true);
  });
  it('fills canonical severity, recommendation and unique finding IDs', async () => {
    const failing: Check = { version: '2.0.0', run: () => ({ status: 'FAIL', evidence: [], coverage: { status: 'complete' },
      findings: [1, 2].map(n => ({ kind: 'violation' as const, message: 'Bad ' + n, location: { file: 'a.ts', line: n }, evidence: [{ type: 'diagnostic' as const, description: 'Parser error.' }] })) }) };
    const report = await doctor(gates({ 'typescript.documentation.syntax': failing }));
    const [assessment] = report.assessments;
    expect(assessment!.evaluator).toEqual({ type: 'quality-gate', id: 'typescript.documentation.syntax', version: '2.0.0' });
    expect(assessment!.findings.map(f => [f.id, f.severity, f.recommendation?.summary])).toEqual([['finding-1', 'low', 'Correct invalid TSDoc syntax.'], ['finding-2', 'low', 'Correct invalid TSDoc syntax.']]);
    expect(report.summary.compliance).toBe('non_compliant');
  });
  it('never turns missing, failing or invalid checks into conclusions', async () => {
    const throwing: Check = { version: '1.0.0', run: () => { throw new Error('boom'); } };
    const invalid: Check = { version: '1.0.0', run: () => ({ status: 'PASS', findings: [], evidence: [], coverage: { status: 'partial' } }) };
    expect(statuses(await doctor(gates({ 'typescript.documentation.syntax': undefined as unknown as Check })))[0]).toBe('TS-DOC-001:syntax:NOT_EVALUATED');
    const errored = await doctor(gates({ 'typescript.documentation.syntax': throwing }));
    expect(errored.assessments[0]!.limitations?.[0]?.message).toContain('boom');
    expect(errored.execution.status).toBe('partial');
    const rejected = await doctor(gates({ 'typescript.documentation.syntax': invalid }));
    expect(rejected.assessments[0]!.limitations?.[0]?.code).toBe('GATE_RESULT_INVALID');
    expect(rejected.summary.compliance).toBe('undetermined');
  });
  it('records non-applicability and unknown conditions', async () => {
    const report = await doctor(gates({}, false));
    expect(report.assessments.every(a => a.status === 'NOT_APPLICABLE' && a.evaluator.type === 'engine')).toBe(true);
    expect(report.summary.compliance).toBe('not_applicable');
    const unknown = await doctor({ checks: gates().checks, conditions: {} });
    expect(unknown.assessments.every(a => a.limitations?.[0]?.code === 'CONDITION_UNAVAILABLE')).toBe(true);
  });
  it('filters by category and rejects unknown categories', async () => {
    expect((await doctor(gates(), ['documentation'])).requirements).toHaveLength(2);
    await expect(doctor(gates(), ['compiler'])).rejects.toThrow(UsageError);
  });
});
