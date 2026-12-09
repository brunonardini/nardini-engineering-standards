import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { diffChangePlan, parseContractYaml, validateChangePlan, validateStructure } from '../src/index.js';
import type { ChangePlan, DiagnosticReport, EngineeringRequirement } from '../src/index.js';

const fixture = (name: string): string => readFileSync(new URL('fixtures/' + name, import.meta.url), 'utf8');
const json = <T>(name: string): T => JSON.parse(fixture(name)) as T;
const install = (): ChangePlan => json('change-plan-install.json');
const fix = (): ChangePlan => json('change-plan-fix.json');
const empty = (): ChangePlan => json('change-plan-empty.json');
const current = (): Record<string, string | null> => json('change-plan-current-files.json');
const syntax = parseContractYaml(fixture('syntax.yaml')).value as EngineeringRequirement;
const hash = (text: string): string => createHash('sha256').update(text, 'utf8').digest('hex');
const codes = (result: { diagnostics: { code: string }[] }): string[] => result.diagnostics.map(d => d.code);
const warnings = (result: { warnings: { code: string }[] }): string[] => result.warnings.map(w => w.code);

/** The fixture report, with the finding the fix plan remediates marked as automatically fixable. */
function sourceReport(): DiagnosticReport {
  const report = json<DiagnosticReport>('report.json');
  report.assessments[0]!.findings[0]!.remediation = { type: 'automatic', fixId: 'typescript.documentation.syntax' };
  return report;
}
const fullContext = () => ({ requirements: [syntax], sourceReport: sourceReport(), currentFiles: current() });
/** Set a change's content and keep its after hash consistent, isolating the rule under test. */
function setContent(plan: ChangePlan, index: number, content: string): void {
  const change = plan.changes[index]!;
  change.content = content;
  change.after = { sha256: hash(content) };
}

describe('valid plans and normative examples', () => {
  it('accepts install, fix and empty plans with complete context', () => {
    expect(validateChangePlan(install(), fullContext())).toMatchObject({ valid: true, diagnostics: [], warnings: [] });
    expect(validateChangePlan(fix(), fullContext())).toMatchObject({ valid: true, diagnostics: [], warnings: [] });
    expect(validateChangePlan(empty())).toMatchObject({ valid: true, diagnostics: [], warnings: [] });
  });
  it('keeps the specification examples equal to validated fixtures', () => {
    const doc = readFileSync(new URL('../../../specifications/change-plan.md', import.meta.url), 'utf8');
    const examples = [...doc.matchAll(/```json\n([\s\S]*?)\n```/g)].map(match => JSON.parse(match[1]!) as unknown);
    expect(examples).toEqual([install(), fix()]);
  });
  it('does not mutate its input', () => {
    const plan = Object.freeze(install());
    expect(validateChangePlan(plan, fullContext()).valid).toBe(true);
  });
});

describe('structure', () => {
  it.each([
    ['unsupported version', (p: ChangePlan) => { (p as { schemaVersion: string }).schemaVersion = '1.1.0'; }, 'UNSUPPORTED_VERSION'],
    ['file mode field', (p: ChangePlan) => { Object.assign(p.changes[0]!, { mode: '0755' }); }, 'SCHEMA_ADDITIONALPROPERTIES'],
    ['repository root path', (p: ChangePlan) => { p.changes[0]!.path = '.'; }, 'SCHEMA_NOT'],
    ['traversal path', (p: ChangePlan) => { p.changes[0]!.path = '../outside.js'; }, 'SCHEMA_PATTERN'],
    ['empty reasons', (p: ChangePlan) => { (p.changes[0] as { reasons: unknown[] }).reasons = []; }, 'SCHEMA_MINITEMS'],
    ['command instruction without command', (p: ChangePlan) => { delete p.instructions[0]!.command; }, 'SCHEMA_REQUIRED'],
    ['manual instruction with command', (p: ChangePlan) => { p.instructions[0]!.type = 'manual'; }, 'SCHEMA_NOT'],
    ['null registry version', (p: ChangePlan) => { (p.versions as { registry: unknown }).registry = null; }, 'SCHEMA_TYPE']
  ] as const)('rejects %s', (_label, mutate, code) => {
    const plan = install(); mutate(plan);
    expect(codes(validateStructure('change-plan', plan))).toContain(code);
  });
});

describe('semantic rules', () => {
  it.each([
    ['create with a prior hash', (p: ChangePlan) => { p.changes[0]!.before = { sha256: hash('x') }; }, 'CREATE_PRECONDITION'],
    ['modify without a prior hash', (p: ChangePlan) => { p.changes[1]!.before = null; }, 'MISSING_PRECONDITION'],
    ['delete with content', (p: ChangePlan) => { p.changes[1]!.operation = 'delete'; }, 'DELETE_CONTENT'],
    ['modify without content', (p: ChangePlan) => { delete p.changes[1]!.content; }, 'MISSING_CONTENT'],
    ['content that does not match its hash', (p: ChangePlan) => { p.changes[0]!.content += '\n'; }, 'CONTENT_HASH'],
    ['no-op modification', (p: ChangePlan) => { p.changes[1]!.after = p.changes[1]!.before!; setContent(p, 1, current()['package.json']!); }, 'NO_OP_CHANGE'],
    ['duplicate path', (p: ChangePlan) => { p.changes[1]!.path = 'eslint.config.js'; }, 'DUPLICATE_PATH'],
    ['case-colliding path', (p: ChangePlan) => { p.changes[1]!.path = 'ESLint.config.js'; }, 'CASE_COLLISION'],
    ['file that is also a directory', (p: ChangePlan) => { p.changes[1]!.path = 'eslint.config.js/package.json'; }, 'PATH_CONFLICT'],
    ['install with a source report', (p: ChangePlan) => { p.source = { reportId: 'report-001' }; }, 'UNEXPECTED_SOURCE'],
    ['install reason with a finding', (p: ChangePlan) => { p.changes[0]!.reasons[0]!.findingId = 'finding-001'; }, 'INSTALL_REASON'],
    ['missing domain standard version', (p: ChangePlan) => { p.versions.standards = {}; }, 'STANDARD_VERSION'],
    ['binary content', (p: ChangePlan) => { setContent(p, 0, 'a\0b'); }, 'BINARY_CONTENT'],
    ['unpaired surrogate', (p: ChangePlan) => { setContent(p, 0, 'a\uD800b'); }, 'NOT_UTF8'],
    ['oversized change', (p: ChangePlan) => { setContent(p, 0, 'x'.repeat(2 * 1_048_576 + 1)); }, 'CONTENT_TOO_LARGE']
  ] as const)('rejects %s', (_label, mutate, code) => {
    const plan = install(); mutate(plan);
    expect(validateStructure('change-plan', plan).valid).toBe(true);
    expect(codes(validateChangePlan(plan))).toContain(code);
  });
  it.each([
    ['fix without source', (p: ChangePlan) => { delete p.source; }, 'MISSING_SOURCE'],
    ['fix reason without fixId', (p: ChangePlan) => { delete p.changes[0]!.reasons[0]!.fixId; }, 'FIX_REASON'],
    ['fix reason without findingId', (p: ChangePlan) => { delete p.changes[0]!.reasons[0]!.findingId; }, 'FIX_REASON']
  ] as const)('rejects %s', (_label, mutate, code) => {
    const plan = fix(); mutate(plan);
    expect(codes(validateChangePlan(plan))).toContain(code);
  });
  it('bounds the combined plan content', () => {
    const plan = install();
    const content = 'y'.repeat(2 * 1_048_576);
    plan.changes = Array.from({ length: 17 }, (_, i) => ({ path: 'big/' + i + '.txt', operation: 'create' as const, before: null, content, after: { sha256: hash(content) }, reasons: [{ requirementId: 'TS-DOC-001' }] }));
    expect(codes(validateChangePlan(plan))).toEqual(['PLAN_TOO_LARGE']);
  });
  it('accepts deletions with a prior hash', () => {
    const plan = install();
    plan.changes = [{ path: '.eslintrc.json', operation: 'delete', before: { sha256: hash('{}\n') }, reasons: [{ requirementId: 'TS-DOC-001' }] }];
    expect(validateChangePlan(plan, { requirements: [syntax], currentFiles: { '.eslintrc.json': '{}\n' } }).diagnostics).toEqual([]);
  });
});

describe('context verification', () => {
  it('reports unverified references as warnings, never as verified', () => {
    const result = validateChangePlan(fix());
    expect(result.valid).toBe(true);
    expect(warnings(result)).toEqual(['CONTEXT_UNAVAILABLE', 'SOURCE_UNVERIFIED', 'LINE_ENDINGS_UNVERIFIED']);
  });
  it('rejects unknown requirements when requirements are supplied', () => {
    const plan = install(); plan.changes[0]!.reasons[0]!.requirementId = 'TS-DOC-999';
    expect(codes(validateChangePlan(plan, fullContext()))).toEqual(['UNKNOWN_REQUIREMENT']);
  });
  it.each([
    ['another report', (r: DiagnosticReport) => { r.id = 'report-999'; }, 'SOURCE_MISMATCH'],
    ['a manual remediation', (r: DiagnosticReport) => { r.assessments[0]!.findings[0]!.remediation = { type: 'manual' }; }, 'UNKNOWN_FINDING'],
    ['a different fixId', (r: DiagnosticReport) => { r.assessments[0]!.findings[0]!.remediation!.fixId = 'other.fix'; }, 'UNKNOWN_FINDING'],
    ['a missing finding', (r: DiagnosticReport) => { r.assessments[0]!.findings[0]!.id = 'finding-999'; }, 'UNKNOWN_FINDING'],
    ['an invalid report', (r: DiagnosticReport) => { (r as { schemaVersion: string }).schemaVersion = '9.0.0'; }, 'INVALID_SOURCE']
  ] as const)('rejects a fix plan whose source report has %s', (_label, mutate, code) => {
    const report = sourceReport(); mutate(report);
    expect(codes(validateChangePlan(fix(), { ...fullContext(), sourceReport: report }))).toEqual([code]);
  });
  it('verifies preconditions against current files', () => {
    expect(codes(validateChangePlan(install(), { ...fullContext(), currentFiles: { ...current(), 'eslint.config.js': 'export default [];\n' } }))).toEqual(['PRECONDITION_MISMATCH']);
    expect(codes(validateChangePlan(install(), { ...fullContext(), currentFiles: { ...current(), 'package.json': '{}\n' } }))).toEqual(['PRECONDITION_MISMATCH']);
    expect(codes(validateChangePlan(install(), { ...fullContext(), currentFiles: { ...current(), 'package.json': null } }))).toEqual(['PRECONDITION_MISMATCH']);
  });
  it('requires modifications to keep line endings and final newlines', () => {
    const crlf = current()['package.json']!.replaceAll('\n', '\r\n');
    const plan = install(); plan.changes[1]!.before = { sha256: hash(crlf) };
    const files = { ...current(), 'package.json': crlf };
    expect(codes(validateChangePlan(plan, { ...fullContext(), currentFiles: files }))).toEqual(['LINE_ENDINGS_CHANGED']);
    setContent(plan, 1, install().changes[1]!.content!.replaceAll('\n', '\r\n'));
    expect(validateChangePlan(plan, { ...fullContext(), currentFiles: files }).diagnostics).toEqual([]);
    setContent(plan, 1, plan.changes[1]!.content!.trimEnd());
    expect(codes(validateChangePlan(plan, { ...fullContext(), currentFiles: files }))).toEqual(['FINAL_NEWLINE_CHANGED']);
  });
  it('does not constrain files whose line endings are already mixed', () => {
    const mixed = 'a\r\nb\n';
    const plan = install();
    plan.changes = [{ path: 'mixed.txt', operation: 'modify', before: { sha256: hash(mixed) }, content: 'a\nb\nc\n', after: { sha256: hash('a\nb\nc\n') }, reasons: [{ requirementId: 'TS-DOC-001' }] }];
    expect(validateChangePlan(plan, { requirements: [syntax], currentFiles: { 'mixed.txt': mixed } }).diagnostics).toEqual([]);
  });
});

describe('display diff', () => {
  it('renders deterministic unified diffs and marks created and deleted files', () => {
    const plan = install();
    plan.changes.push({ path: 'legacy.txt', operation: 'delete', before: { sha256: hash('old\n') }, reasons: [{ requirementId: 'TS-DOC-001' }] });
    const files = { ...current(), 'legacy.txt': 'old\n' };
    const diffs = diffChangePlan(plan, files);
    expect(diffChangePlan(plan, files)).toEqual(diffs);
    expect(diffs.map(d => d.operation)).toEqual(['create', 'modify', 'delete']);
    expect(diffs[0]!.diff.split('\n').slice(0, 3)).toEqual(['new file', '--- /dev/null', '+++ b/eslint.config.js']);
    expect(diffs[1]!.diff).toBe([
      '--- a/package.json', '+++ b/package.json', '@@ -2,6 +2,8 @@',
      '   "name": "example-api",', '   "private": true,', '   "devDependencies": {',
      '+    "eslint": "10.16.0",', '+    "eslint-plugin-tsdoc": "0.5.4",',
      '     "typescript": "5.9.3"', '   }', ' }', ''
    ].join('\n'));
    expect(diffs[2]!.diff).toBe('deleted file\n--- a/legacy.txt\n+++ /dev/null\n@@ -1,1 +0,0 @@\n-old\n');
  });
  it('separates distant hunks and marks missing final newlines', () => {
    const before = Array.from({ length: 20 }, (_, i) => 'line ' + i + '\n').join('');
    const after = before.replace('line 1\n', 'line one\n').replace('line 18\n', '').replace('line 19\n', 'line 19');
    const plan = fix();
    setContent(plan, 0, after);
    const diff = diffChangePlan(plan, { 'packages/api/src/users.ts': before })[0]!.diff;
    expect(diff.match(/^@@/gm)).toHaveLength(2);
    expect(diff).toContain('-line 19\n+line 19\n\\ No newline at end of file');
  });
  it('replaces the whole file when the edit distance is very large', () => {
    const before = Array.from({ length: 3000 }, (_, i) => 'a' + i + '\n').join('');
    const after = Array.from({ length: 3000 }, (_, i) => 'b' + i + '\n').join('');
    const plan = fix(); setContent(plan, 0, after);
    const diff = diffChangePlan(plan, { 'packages/api/src/users.ts': before })[0]!.diff;
    expect(diff.split('\n').filter(line => line.startsWith('-a')).length).toBe(3000);
    expect(diff.split('\n').filter(line => line.startsWith('+b')).length).toBe(3000);
  });
  it('requires current content for modifications and deletions', () => {
    expect(() => diffChangePlan(fix(), {})).toThrow('Current content is required');
  });
});
