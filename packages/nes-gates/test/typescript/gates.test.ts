import { mkdtempSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, describe, expect, it } from 'vitest';
import { resolveDomain, runDoctor, scanProject } from '@nardini/nes-core';
import type { DiagnosticReport, LoadedRegistry } from '@nardini/nes-core';
import { typescriptGates } from '../../src/typescript/index.js';

/** The canonical standard content, read from the repository as a Registry would distribute it. */
function repositoryRegistry(): LoadedRegistry {
  const root = fileURLToPath(new URL('../../../../', import.meta.url));
  const artifacts = new Map<string, string>();
  const walk = (relative: string): void => {
    for (const name of readdirSync(join(root, relative))) {
      const path = relative + '/' + name;
      if (statSync(join(root, path)).isDirectory()) walk(path);
      else artifacts.set(path, readFileSync(join(root, path), 'utf8'));
    }
  };
  walk('standards');
  return { version: '1.0.0', artifacts };
}
const domain = resolveDomain(repositoryRegistry(), 'ts');

const temporary: string[] = [];
afterEach(() => { for (const path of temporary.splice(0)) rmSync(path, { recursive: true, force: true }); });
function project(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), 'nes-gates-'));
  temporary.push(root);
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  }
  return root;
}

const json = (value: unknown): string => JSON.stringify(value, null, 2) + '\n';
const strictConfig = {
  compilerOptions: {
    strict: true, noUncheckedIndexedAccess: true, exactOptionalPropertyTypes: true, noImplicitOverride: true,
    noFallthroughCasesInSwitch: true, noImplicitReturns: true, verbatimModuleSyntax: true, module: 'NodeNext', moduleResolution: 'NodeNext', outDir: 'build'
  }
};
const conforming = (): Record<string, string> => ({
  'package.json': json({ name: 'fixture', scripts: { lint: 'eslint . --max-warnings 0' }, devDependencies: { eslint: '10.16.0', 'typescript-eslint': '8.74.0', 'eslint-plugin-tsdoc': '0.5.4' } }),
  'eslint.config.js': "import tseslint from 'typescript-eslint';\nimport tsdoc from 'eslint-plugin-tsdoc';\nexport default [...tseslint.configs.recommended, { plugins: { tsdoc }, rules: { 'tsdoc/syntax': 'error' } }];\n",
  'tsconfig.json': json(strictConfig),
  'src/charge.ts': [
    '/**',
    ' * Charges the card and records the payment.',
    ' * @param order - Order to charge; its total must be positive.',
    ' * @throws PaymentDeclinedError when the issuer declines the charge.',
    ' */',
    'export function charge(order: { total: number }): number {',
    "  if (order.total <= 0) throw new Error('declined');",
    '  return order.total;',
    '}',
    ''
  ].join('\n'),
  'src/charge.test.ts': '/** @return broken */\nexport const x = 1;\n',
  'src/schema.ts': '/* Generated from schema. Do not edit. */\n/** @return broken */\nexport const y = 1;\n',
  'src/types.d.ts': '/** @return broken */\nexport declare const z: number;\n',
  'build/charge.ts': '/** @return broken */\nexport const w = 1;\n',
  'test/tsconfig.json': json({ compilerOptions: {} })
});

async function doctor(files: Record<string, string>): Promise<DiagnosticReport> {
  return runDoctor({ project: await scanProject(project(files)), domain, gates: typescriptGates, engineVersion: '1.0.0' });
}
const status = (report: DiagnosticReport, strategyCheck: string): string =>
  report.assessments.find(a => a.evaluator.id === strategyCheck)?.status ?? 'missing';
const findings = (report: DiagnosticReport, check: string): string[] =>
  report.assessments.filter(a => a.evaluator.id === check).flatMap(a => a.findings.map(f => f.kind + ' ' + (f.location?.file ?? '') + ':' + (f.location?.line ?? '') + ' ' + f.message));

describe('conforming project', () => {
  it('passes every deterministic requirement and leaves semantic review pending', async () => {
    const report = await doctor(conforming());
    expect(report.assessments.filter(a => a.status === 'FAIL').map(a => a.requirementId)).toEqual([]);
    expect(report.summary.compliance).toBe('compliant');
    expect(report.summary.requirements).toMatchObject({ total: 17, passed: 14, failed: 0, unresolved: 3 });
    expect(report.coverage.semantic).toBe('none');
  });
  it('excludes tests, generated files, declarations and build outputs with reasons', async () => {
    const syntax = (await doctor(conforming())).assessments.find(a => a.requirementId === 'TS-DOC-001')!;
    expect(syntax.coverage).toEqual({ status: 'complete', unit: 'file', discovered: 5, evaluated: 1, excluded: 4 });
    expect(syntax.limitations?.find(l => l.code === 'EXCLUSION_REASON')?.message)
      .toBe('Excluded by the standard scope: 1 build outputs, 1 tests, 1 generated files, 1 declaration files.');
    const strict = (await doctor(conforming())).assessments.find(a => a.requirementId === 'TS-CMP-001')!;
    expect(strict.coverage).toMatchObject({ discovered: 2, evaluated: 1, excluded: 1 });
  });
  it('does not change the project', async () => {
    const files = conforming();
    const root = project(files);
    await runDoctor({ project: await scanProject(root), domain, gates: typescriptGates, engineVersion: '1.0.0' });
    const after = await scanProject(root);
    expect(after.files).toEqual(Object.keys(files).sort());
    for (const [path, content] of Object.entries(files)) expect(readFileSync(join(root, path), 'utf8')).toBe(content);
  });
});

describe('documentation checks', () => {
  const source = [
    '/**',
    ' * Loads a user. See {@link UserStore',
    ' * @param userId - Identifier.',
    ' * @typeParam T - Missing type parameter.',
    ' */',
    'export function loadUser(id: string): string { return id; }',
    '/** @deprecated */',
    'export function old(): void {}',
    '/** Gets the user name. */',
    'export function getUserName(): string { return ""; }',
    'export class Store {',
    '  /** Saves. */',
    "  save(): void { throw new Error('read-only'); }",
    '}',
    '/** @param options - Destructured parameters are not reported. */',
    'export function configure({ debug }: { debug: boolean }): boolean { return debug; }',
    'export function safe(): number { try { throw new Error(); } catch { return 1; } }',
    ''
  ].join('\n');
  it('reports syntax, parameter and deprecation violations with locations', async () => {
    const report = await doctor({ ...conforming(), 'src/user.ts': source });
    expect(status(report, 'typescript.documentation.syntax')).toBe('FAIL');
    expect(findings(report, 'typescript.documentation.syntax')).toEqual(['violation src/user.ts:2 The TSDoc inline tag name is missing its closing "}"']);
    expect(findings(report, 'typescript.documentation.parameters')).toEqual([
      'violation src/user.ts:1 @param "userId" does not match any parameter of the declaration.',
      'violation src/user.ts:1 @typeParam "T" does not match any type parameter of the declaration.'
    ]);
    expect(findings(report, 'typescript.documentation.deprecation')).toEqual(['violation src/user.ts:7 @deprecated gives no alternative or reason.']);
    expect(report.summary.compliance).toBe('non_compliant');
  });
  it('reports heuristic candidates, never violations', async () => {
    const report = await doctor({ ...conforming(), 'src/user.ts': source });
    expect(findings(report, 'typescript.documentation.redundancy')).toEqual([
      'candidate src/user.ts:9 The summary of getUserName may only restate its name.',
      'candidate src/user.ts:12 The summary of save may only restate its name.'
    ]);
    expect(findings(report, 'typescript.documentation.contracts')).toEqual(['candidate src/user.ts:13 Store.save throws but does not document @throws.']);
    expect(status(report, 'typescript.documentation.contracts')).toBe('REVIEW_REQUIRED');
  });
  it('accepts custom tags declared in tsdoc.json', async () => {
    const files = { ...conforming(), 'src/tag.ts': '/** Adds meaning.\n * @audience internal\n */\nexport const tagged = 1;\n' };
    expect(status(await doctor(files), 'typescript.documentation.syntax')).toBe('FAIL');
    const tsdoc = json({ $schema: 'https://developer.microsoft.com/json-schemas/tsdoc/v0/tsdoc.schema.json', tagDefinitions: [{ tagName: '@audience', syntaxKind: 'block' }] });
    expect(status(await doctor({ ...files, 'tsdoc.json': tsdoc }), 'typescript.documentation.syntax')).toBe('PASS');
  });
});

describe('compiler and module checks', () => {
  it('reads effective options through extends', async () => {
    const files = { ...conforming(), 'tsconfig.base.json': json(strictConfig), 'tsconfig.json': json({ extends: './tsconfig.base.json' }) };
    const report = await doctor(files);
    expect(report.assessments.filter(a => a.requirementId.startsWith('TS-CMP') || a.requirementId.startsWith('TS-MOD')).map(a => a.status)).toEqual(Array(7).fill('PASS'));
  });
  it('reports each missing option', async () => {
    const report = await doctor({ ...conforming(), 'tsconfig.json': json({ compilerOptions: { module: 'ESNext' } }) });
    expect(findings(report, 'typescript.compiler.strict')).toEqual(['violation tsconfig.json: Strict is not enabled.']);
    expect(findings(report, 'typescript.compiler.safety-flags')).toEqual(['violation tsconfig.json: NoImplicitOverride, noFallthroughCasesInSwitch, noImplicitReturns not enabled.']);
    expect(findings(report, 'typescript.modules.resolution')).toEqual(['violation tsconfig.json: Code run by Node.js should use module and moduleResolution NodeNext or Node16.']);
    expect(status(report, 'typescript.modules.isolated-modules')).toBe('FAIL');
    expect(report.summary.compliance).toBe('non_compliant');
  });
  it('expects Bundler resolution next to a bundler configuration', async () => {
    const bundled = { ...conforming(), 'vite.config.ts': 'export default {};\n' };
    expect(status(await doctor(bundled), 'typescript.modules.resolution')).toBe('FAIL');
    const config = { compilerOptions: { ...strictConfig.compilerOptions, module: 'ESNext', moduleResolution: 'Bundler' } };
    expect(status(await doctor({ ...bundled, 'tsconfig.json': json(config) }), 'typescript.modules.resolution')).toBe('PASS');
  });
  it('leaves configurations with unresolvable extends unresolved instead of failing them', async () => {
    const files = { ...conforming(), 'tsconfig.json': json({ extends: '@missing/tsconfig' }) };
    // Without the resolved outDir, build/ would be assessed as source.
    delete (files as Record<string, string>)['build/charge.ts'];
    const report = await doctor(files);
    expect(status(report, 'typescript.compiler.strict')).toBe('REVIEW_REQUIRED');
    expect(report.summary.compliance).toBe('undetermined');
  });
  it('never reads configuration outside the project', async () => {
    const outside = project({ 'tsconfig.json': json(strictConfig) });
    const report = await doctor({ ...conforming(), 'tsconfig.json': json({ extends: join(outside, 'tsconfig.json') }) });
    expect(status(report, 'typescript.compiler.strict')).toBe('REVIEW_REQUIRED');
  });
  it('requires a tsconfig.json when TypeScript sources exist', async () => {
    const files = conforming();
    delete files['tsconfig.json'];
    expect(findings(await doctor(files), 'typescript.compiler.strict')).toEqual(['violation .: No tsconfig.json was found outside tests.']);
  });
});

describe('linting checks', () => {
  it('reports missing linting setup', async () => {
    const files = { ...conforming(), 'package.json': json({ scripts: {} }), '.eslintrc.json': '{}' };
    delete (files as Record<string, string>)['eslint.config.js'];
    const report = await doctor(files);
    expect(findings(report, 'typescript.linting.typescript-eslint')).toEqual(['violation .eslintrc.json: Only a legacy .eslintrc.json configuration exists; use an eslint.config.* flat configuration.']);
    expect(status(report, 'typescript.linting.tsdoc-rule')).toBe('FAIL');
    expect(status(report, 'typescript.linting.max-warnings')).toBe('FAIL');
    expect(status(report, 'typescript.linting.lint-script')).toBe('FAIL');
  });
  it('requires review when configuration cannot be read statically', async () => {
    const report = await doctor({ ...conforming(), 'eslint.config.js': "import shared from '@company/eslint-config';\nexport default shared;\n",
      'package.json': json({ scripts: { lint: 'turbo run lint' }, devDependencies: { 'typescript-eslint': '8.74.0' } }) });
    expect(status(report, 'typescript.linting.typescript-eslint')).toBe('REVIEW_REQUIRED');
    expect(status(report, 'typescript.linting.max-warnings')).toBe('REVIEW_REQUIRED');
    expect(status(report, 'typescript.linting.tsdoc-rule')).toBe('FAIL');
  });
});

describe('applicability', () => {
  it('is not applicable without TypeScript', async () => {
    const report = await doctor({ 'package.json': json({ name: 'js-only' }), 'index.js': 'export {};\n' });
    expect(report.summary.compliance).toBe('not_applicable');
    expect(report.assessments.every(a => a.status === 'NOT_APPLICABLE')).toBe(true);
  });
});
