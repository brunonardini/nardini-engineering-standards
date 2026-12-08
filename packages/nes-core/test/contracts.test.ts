import { describe, expect, it } from 'vitest';
import { readFileSync, mkdtempSync, cpSync, writeFileSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { execFileSync } from 'node:child_process';
import { stringify } from 'yaml';
import { aggregateReport, parseContractJson, parseContractYaml, selectRequirements, validateAssessment, validateCatalogs, validateReport, validateRequirement, validateStructure } from '../src/index.js';
import type { AssessmentResult, DiagnosticReport, EngineeringRequirement } from '../src/index.js';

const fixture = (name: string): string => readFileSync(new URL('fixtures/' + name, import.meta.url), 'utf8');
const yaml = (name: string): EngineeringRequirement => parseContractYaml(fixture(name)).value as EngineeringRequirement;
const syntax = yaml('syntax.yaml');
const semantic = yaml('semantic.yaml');
const python = yaml('python.yaml');
const report = (): DiagnosticReport => JSON.parse(fixture('report.json')) as DiagnosticReport;
const derived = (): DiagnosticReport => JSON.parse(fixture('derived-report.json')) as DiagnosticReport;
const assessment = (): AssessmentResult => JSON.parse(fixture('violation.json')) as AssessmentResult;
const candidate = (): AssessmentResult => JSON.parse(fixture('candidate.json')) as AssessmentResult;
const recompute = (r: DiagnosticReport): DiagnosticReport => Object.assign(r, aggregateReport(r));
const codes = (result: { diagnostics: { code: string }[] }): string[] => result.diagnostics.map(d => d.code);

function single(level: 'MUST' | 'SHOULD' | 'MAY' = 'MUST', status: AssessmentResult['status'] = 'PASS'): DiagnosticReport {
  const r = report();
  r.requirements = [r.requirements[0]!];
  r.requirements[0]!.level = level;
  r.assessmentPlan = [r.assessmentPlan[0]!];
  const a = r.assessments[0]!;
  r.assessments = [a];
  a.status = status;
  a.findings = [];
  a.evidence = [{ type: 'execution', description: 'All selected units evaluated by the trusted verifier.' }];
  if (status === 'FAIL') a.findings = assessment().findings;
  if (['NOT_EVALUATED', 'ERROR', 'REVIEW_REQUIRED'].includes(status)) a.limitations = [{ code: 'PENDING', message: 'Evaluation incomplete.' }];
  if (status === 'NOT_EVALUATED') { a.coverage = { status: 'none' }; a.evaluator = { type: 'engine', id: 'nes-core' }; }
  if (status === 'NOT_APPLICABLE') { r.assessmentPlan[0]!.applicability = 'not_applicable'; a.coverage = { status: 'none' }; }
  return recompute(r);
}

describe('normative examples, serialization and structural boundary', () => {
  it('validates every normative requirement and report example and detects documentation drift', () => {
    for (const requirement of [syntax, semantic, python]) expect(validateRequirement(requirement).valid).toBe(true);
    expect(validateAssessment(assessment(), syntax).diagnostics).toEqual([]);
    expect(validateAssessment(candidate(), semantic).diagnostics).toEqual([]);
    expect(validateReport(report(), { requirements: [syntax, semantic] }).diagnostics).toEqual([]);
    expect(validateReport(derived(), { original: report(), requirements: [syntax, semantic] }).diagnostics).toEqual([]);
    const files = ['engineering-requirement', 'assessment-result', 'diagnostic-report'];
    const expected = [[syntax, semantic, parseContractYaml(fixture('catalog.yaml')).value], [assessment(), candidate()], [report()]];
    files.forEach((name, index) => {
      const doc = readFileSync(new URL('../../../specifications/' + name + '.md', import.meta.url), 'utf8');
      const examples = [...doc.matchAll(/```(yaml|json)\n([\s\S]*?)\n```/g)].map(match =>
        match[1] === 'json' ? JSON.parse(match[2]!) : parseContractYaml(match[2]!).value);
      expect(examples).toEqual(expected[index]);
    });
  });
  it('demonstrates domain independence and round-trips JSON/YAML without meaning loss', () => {
    expect(python.id).toBe('PY-SEC-001');
    for (const value of [syntax, semantic, python, report(), derived()]) {
      expect(JSON.parse(JSON.stringify(value))).toEqual(value);
      expect(parseContractYaml(stringify(value)).value).toEqual(value);
    }
  });
  it.each(['unknown-version.json', 'unsafe-path.json', 'unknown-field.json'])('rejects invalid fixture %s', name => {
    const result = validateStructure('assessment-result', JSON.parse(fixture('invalid/' + name)));
    expect(result.valid).toBe(false);
    expect(result.diagnostics[0]).toHaveProperty('path');
  });
  it('distinguishes unsupported versions from malformed shape', () => {
    expect(codes(validateStructure('engineering-requirement', { ...syntax, schemaVersion: '1.1.0' }))).toEqual(['UNSUPPORTED_VERSION']);
    expect(codes(validateStructure('engineering-requirement', { ...syntax, schemaVersion: '1.1.0', command: 'run' }))).toEqual(['UNSUPPORTED_VERSION', 'SCHEMA_ADDITIONALPROPERTIES']);
    expect(codes(validateStructure('engineering-requirement', {}))).toContain('SCHEMA_REQUIRED');
  });
  it('parses bounded JSON input without coercion', () => {
    expect(parseContractJson(fixture('violation.json')).value).toEqual(assessment());
    expect(codes(parseContractJson('{"a":1}', { maxBytes: 4 }))).toEqual(['INPUT_TOO_LARGE']);
    expect(codes(parseContractJson('{'))).toEqual(['INVALID_JSON']);
    expect(codes(parseContractJson('{"__proto__":{}}'))).toEqual(['INVALID_JSON']);
  });
  it.each(['../x', 'a/../x', './x', '/etc/passwd', 'C:/x', 'a\\b', 'a//b', 'a/', 'a/%2e%2e/x', 'a/./b'])('rejects unsafe/non-normalized path %s', path => {
    const a = assessment(); a.scope.path = path;
    expect(validateStructure('assessment-result', a).valid).toBe(false);
  });
  it.each([
    (a: AssessmentResult) => { a.scope = { type: 'symbol', path: '.' }; },
    (a: AssessmentResult) => { a.findings[0]!.location = { file: 'src/a.ts', column: 1 }; },
    (a: AssessmentResult) => { a.findings[0]!.location = { file: 'src/a.ts', line: 0 }; },
    (a: AssessmentResult) => { a.findings[0]!.location = { file: 'src/a.ts', pointer: '/bad~2' }; },
    (a: AssessmentResult) => { a.durationMs = -1; },
    (a: AssessmentResult) => { a.coverage.evaluated = -1; },
    (a: AssessmentResult) => { a.status = 'WARN' as AssessmentResult['status']; },
    (a: AssessmentResult) => { a.findings[0]!.remediation = { type: 'automatic' }; }
  ])('rejects malformed scopes, locations, enums and counts', mutate => {
    const a = assessment(); mutate(a); expect(validateStructure('assessment-result', a).valid).toBe(false);
  });
  it('rejects non-JSON input, cycles, and prototype keys without coercion', () => {
    const cycle: unknown[] = []; cycle.push(cycle);
    for (const data of [NaN, new Date(), cycle, JSON.parse('{"__proto__":{}}')]) expect(codes(validateStructure('assessment-result', data))).toContain('INVALID_JSON');
    const a = assessment(); Object.freeze(a);
    expect(validateStructure('assessment-result', a).valid).toBe(true);
  });
});

describe('YAML and registry integrity', () => {
  it.each([
    'id: one\nid: two', 'value: !execute dangerous', 'value: !!js/function function() {}',
    'value: .nan', '__proto__: dangerous', 'value: &a [*a]', '---\nid: a\n---\nid: b',
    'x'.repeat(1_048_577), 'a: ' + '['.repeat(70) + '0' + ']'.repeat(70)
  ])('rejects unsafe YAML input %#', text => { expect(parseContractYaml(text).valid).toBe(false); });
  it('bounds alias expansion', () => {
    expect(parseContractYaml('a: &a [1,2]\nb: &b [*a,*a,*a,*a,*a,*a,*a,*a]\nc: [*b,*b,*b,*b]').valid).toBe(false);
  });
  const domain = () => ({
    catalog: fixture('catalog.yaml'),
    documents: { 'requirements/documentation/tsdoc-syntax.yaml': syntax, 'requirements/documentation/semantic-value.yaml': semantic }
  });
  it('validates catalog references and complete registry context', () => {
    expect(validateCatalogs([domain()], ['typescript/documentation.md']).diagnostics).toEqual([]);
  });
  it('distinguishes missing context and missing references', () => {
    expect(validateCatalogs([domain()]).warnings.length).toBeGreaterThan(0);
    expect(codes(validateCatalogs([domain()], []))).toContain('MISSING_REFERENCE');
  });
  it('rejects missing documents, duplicate IDs, aliases and catalog entries', () => {
    expect(codes(validateCatalogs([{ catalog: fixture('catalog.yaml'), documents: {} }]))).toContain('MISSING_DOCUMENT');
    expect(codes(validateCatalogs([domain(), domain()]))).toContain('DUPLICATE');
    const catalog = parseContractYaml(fixture('catalog.yaml')).value as { requirements: string[] };
    catalog.requirements.push(catalog.requirements[0]!);
    expect(validateCatalogs([{ ...domain(), catalog }]).valid).toBe(false);
  });
  it('rejects traversal references and arbitrary command fields', () => {
    for (const target of ['../outside', 'a//b', 'a/./b', '..#anchor', 'a/..#anchor', 'https://example.com/file']) {
      expect(validateRequirement({ ...syntax, references: [{ type: 'standard', target }] }).valid).toBe(false);
    }
    const catalog = parseContractYaml(fixture('catalog.yaml')).value as { requirements: string[] };
    catalog.requirements = ['../escape.yaml'];
    expect(validateCatalogs([{ ...domain(), catalog }]).valid).toBe(false);
    expect(validateRequirement({ ...syntax, command: 'run' }).valid).toBe(false);
    expect(validateRequirement({ ...syntax, id: 'bad' }).valid).toBe(false);
  });
  it.each([
    (r: EngineeringRequirement) => { r.assessment.strategies.push(r.assessment.strategies[0]!); },
    (r: EngineeringRequirement) => { r.assessment.strategies[0]!.type = 'heuristic'; },
    (r: EngineeringRequirement) => { r.assessment.strategies[0]!.type = 'semantic'; },
    (r: EngineeringRequirement) => { r.assessment.strategies[0]!.purpose = 'candidate-discovery'; },
    (r: EngineeringRequirement) => { delete r.assessment.strategies[0]!.check; }
  ])('rejects invalid strategies %#', mutate => {
    const r = structuredClone(syntax); mutate(r); expect(validateRequirement(r).valid).toBe(false);
  });
  it('validates lifecycle references and excludes deprecated requirements by default', () => {
    const r = structuredClone(syntax); r.lifecycle = { status: 'deprecated', replacedBy: [semantic.id] };
    expect(validateRequirement(r).warnings).not.toEqual([]);
    expect(validateRequirement(r, [r, semantic]).valid).toBe(true);
    expect(validateRequirement(r, [r]).valid).toBe(false);
    r.lifecycle.replacedBy = [r.id];
    expect(validateRequirement(r, [r]).valid).toBe(false);
    expect(selectRequirements([r, semantic]).value).toEqual([semantic]);
    expect(selectRequirements([r, semantic], [r.id]).value).toEqual([r]);
    const missing = selectRequirements([r], [r.id, 'MISSING-ID-001']);
    expect(missing.valid).toBe(false);
    expect(missing.value).toBeUndefined();
    expect(missing.diagnostics).toEqual([{ path: '/1', code: 'UNKNOWN_REQUIREMENT', message: 'Unknown selected requirement: MISSING-ID-001' }]);
  });
});

describe('assessment semantics separate from structure', () => {
  it.each([
    ['unevidenced pass', (a: AssessmentResult) => { a.status = 'PASS'; a.findings = []; }],
    ['partial pass', (a: AssessmentResult) => { a.status = 'PASS'; a.findings = []; a.evidence = [{ type: 'execution', description: 'Completed subset.' }]; a.coverage = { status: 'partial' }; }],
    ['unevidenced violation', (a: AssessmentResult) => { a.findings[0]!.evidence = []; }],
    ['fail without violation', (a: AssessmentResult) => { a.findings = []; }],
    ['unexplained error', (a: AssessmentResult) => { a.status = 'ERROR'; a.findings = []; }],
    ['unexplained unperformed', (a: AssessmentResult) => { a.status = 'NOT_EVALUATED'; a.findings = []; a.coverage = { status: 'none' }; }],
    ['non-applicability without evidence', (a: AssessmentResult) => { a.status = 'NOT_APPLICABLE'; a.findings = []; }],
    ['inconsistent counts', (a: AssessmentResult) => { a.coverage.evaluated = 121; }],
    ['excluded without reasons', (a: AssessmentResult) => { a.coverage.evaluated = 119; a.coverage.excluded = 1; }],
    ['unexplained severity override', (a: AssessmentResult) => { a.findings[0]!.severity = 'critical'; }],
    ['wrong evaluator', (a: AssessmentResult) => { a.evaluator.type = 'agent'; }],
    ['undefined strategy', (a: AssessmentResult) => { a.strategyId = 'other'; }],
    ['different requirement', (a: AssessmentResult) => { a.requirementId = 'TS-DOC-999'; }]
  ] as const)('rejects %s', (_label, mutate) => {
    const a = assessment(); mutate(a);
    expect(validateStructure('assessment-result', a).valid).toBe(true);
    expect(validateAssessment(a, syntax).valid).toBe(false);
  });
  it('enforces heuristic and discovery boundaries', () => {
    const a = candidate(); a.status = 'FAIL'; a.findings[0]!.kind = 'violation';
    expect(validateAssessment(a, semantic).valid).toBe(false);
    a.status = 'PASS'; a.findings = []; a.evidence = [{ type: 'execution', description: 'No candidates.' }];
    expect(validateAssessment(a, semantic).valid).toBe(false);
    a.status = 'REVIEW_REQUIRED'; a.limitations = [];
    expect(validateAssessment(a, semantic).valid).toBe(false);
  });
  it('accepts evidenced non-applicability and documented exclusions/overrides', () => {
    const a = assessment(); a.coverage.evaluated = 119; a.coverage.excluded = 1;
    a.limitations = [{ code: 'EXCLUSION_REASON', message: 'Generated source excluded by scope policy.' }];
    a.findings[0]!.severity = 'critical'; a.findings[0]!.defaultSeverity = 'low'; a.findings[0]!.severityRationale = 'Impacts a security contract.';
    expect(validateAssessment(a, syntax).valid).toBe(true);
    a.status = 'NOT_APPLICABLE'; a.findings = []; a.coverage = { status: 'none' };
    a.evidence = [{ type: 'configuration', description: 'Scope has no applicable source.' }];
    expect(validateAssessment(a, syntax).valid).toBe(true);
  });
  it('enforces default medium severity when omitted by canonical requirement', () => {
    const q = structuredClone(syntax); delete q.severity;
    const a = assessment();
    expect(codes(validateAssessment(a, q))).toContain('SEVERITY_OVERRIDE');
    a.findings[0]!.defaultSeverity = 'medium'; a.findings[0]!.severityRationale = 'Limited impact in the declared scope.';
    expect(validateAssessment(a, q).valid).toBe(true);
  });
  it('requires conditional obligation for MAY violations', () => {
    const q = { ...syntax, level: 'MAY' as const }; const a = assessment();
    expect(validateAssessment(a, q).valid).toBe(false);
    a.evidence = [{ type: 'configuration', code: 'CONDITIONAL_OBLIGATION', description: 'The optional practice is adopted with an applicable obligation.' }];
    expect(validateAssessment(a, q).valid).toBe(true);
  });
});

describe('aggregation and report integrity', () => {
  it.each([
    ['mandatory pass', () => single(), 'compliant'],
    ['mandatory fail', () => single('MUST', 'FAIL'), 'non_compliant'],
    ['mandatory pending', () => single('MUST', 'NOT_EVALUATED'), 'undetermined'],
    ['recommended fail', () => single('SHOULD', 'FAIL'), 'compliant'],
    ['MAY absent', () => single('MAY', 'NOT_APPLICABLE'), 'not_applicable'],
    ['all non-applicable', () => single('MUST', 'NOT_APPLICABLE'), 'not_applicable'],
    ['MUST fail plus pending', report, 'non_compliant'],
    ['heuristic complete semantic pending', () => { const r = report(); r.assessments[0] = single().assessments[0]!; return recompute(r); }, 'undetermined'],
    ['partial scope discovery', () => { const r = single(); r.coverage.scopeDiscovery = 'partial'; return recompute(r); }, 'undetermined'],
    ['unknown applicability', () => { const r = single('MUST', 'NOT_EVALUATED'); r.assessmentPlan[0]!.applicability = 'unknown'; return recompute(r); }, 'undetermined'],
    ['registry unavailable', () => { const r = single(); r.versions.registry = null; r.execution.status = 'partial'; r.limitations.push({ code: 'REGISTRY_UNAVAILABLE', message: 'Not resolved.' }); return recompute(r); }, 'undetermined'],
    ['violation despite registry unavailable', () => { const r = single('MUST', 'FAIL'); r.versions.registry = null; r.execution.status = 'partial'; r.limitations.push({ code: 'REGISTRY_UNAVAILABLE', message: 'Not resolved.' }); return recompute(r); }, 'non_compliant']
  ] as const)('%s', (_label, make, expected) => {
    const r = make(); const before = structuredClone(r);
    expect(aggregateReport(r).summary.compliance).toBe(expected);
    expect(r).toEqual(before);
    expect(validateReport(r).diagnostics).toEqual([]);
  });
  it('does not let optional unknown applicability hide applicable mandatory completeness', () => {
    const r = single(); const optional = single('SHOULD', 'NOT_EVALUATED');
    const q = optional.requirements[0]!; q.id = 'TS-OPT-001';
    const p = optional.assessmentPlan[0]!; p.requirementId = q.id; p.applicability = 'unknown';
    const a = optional.assessments[0]!; a.id = 'optional'; a.requirementId = q.id;
    r.requirements.push(q); r.assessmentPlan.push(p); r.assessments.push(a);
    expect(aggregateReport(r).summary.compliance).toBe('compliant');
  });
  it('empty selection never proves compliance by itself', () => {
    const r = report(); r.requirements = []; r.assessmentPlan = []; r.assessments = [];
    expect(validateReport(recompute(r)).valid).toBe(false);
    r.limitations = [{ code: 'NO_REQUIREMENTS_SELECTED', message: 'Selection is explicitly empty.' }];
    expect(validateReport(recompute(r)).valid).toBe(true);
    expect(r.summary.compliance).toBe('not_applicable');
    r.coverage.scopeDiscovery = 'unknown';
    expect(aggregateReport(r).summary.compliance).toBe('undetermined');
  });
  it('preserves multiple packages and flags contradictions without masking failures', () => {
    const r = single('MUST', 'FAIL');
    const a = structuredClone(single().assessments[0]!); a.id = 'package-2'; a.scope.path = 'packages/other';
    r.assessments.push(a); r.assessmentPlan.push({ ...r.assessmentPlan[0]!, scope: a.scope });
    expect(validateReport(recompute(r)).valid).toBe(true);
    expect(r.summary.requirements.failed).toBe(1);
    const conflict = structuredClone(a); conflict.id = 'conflict'; conflict.scope.path = 'packages/api'; r.assessments.push(conflict);
    expect(codes(validateReport(recompute(r)))).toContain('CONTRADICTION');
    r.limitations.push({ code: 'CONTRADICTORY_RESULTS', message: 'TS-DOC-001 has contradictory verified results.' });
    expect(codes(validateReport(recompute(r)))).toContain('CONTRADICTION');
    r.limitations.at(-1)!.requirementId = 'TS-DOC-0010';
    expect(codes(validateReport(recompute(r)))).toContain('CONTRADICTION');
    r.limitations.at(-1)!.requirementId = 'TS-DOC-001';
    expect(validateReport(recompute(r)).valid).toBe(true);
    expect(r.summary.compliance).toBe('non_compliant');
  });
  it.each([
    ['missing result', (r: DiagnosticReport) => { r.assessments.pop(); }],
    ['orphan result', (r: DiagnosticReport) => { r.assessments[0]!.scope.path = 'outside'; }],
    ['wrong strategy', (r: DiagnosticReport) => { r.assessments[0]!.strategyId = 'other'; }],
    ['duplicate assessment', (r: DiagnosticReport) => { r.assessments.push(structuredClone(r.assessments[0]!)); }],
    ['duplicate finding', (r: DiagnosticReport) => { r.assessments[1]!.findings[0]!.id = 'finding-001'; }],
    ['missing verification plan', (r: DiagnosticReport) => { r.assessmentPlan.pop(); r.assessments.pop(); }],
    ['summary tampering', (r: DiagnosticReport) => { r.summary.requirements.total++; }],
    ['coverage tampering', (r: DiagnosticReport) => { r.coverage.semantic = 'complete'; }],
    ['registry fabricated completion', (r: DiagnosticReport) => { r.versions.registry = null; }],
    ['unknown applicability asserted PASS', (r: DiagnosticReport) => { r.assessmentPlan[0]!.applicability = 'unknown'; }],
    ['missing standard version', (r: DiagnosticReport) => { r.versions.standards = {}; }]
  ] as const)('rejects %s', (_label, mutate) => {
    const r = report(); mutate(r); expect(validateReport(r).valid).toBe(false);
  });
  it('keeps partial verified coverage unresolved without inventing failure', () => {
    const r = single('MUST', 'REVIEW_REQUIRED');
    r.assessments[0]!.coverage = { status: 'partial', unit: 'file', discovered: 10, evaluated: 4, excluded: 0 };
    expect(validateReport(recompute(r)).diagnostics).toEqual([]);
    expect(r.summary.compliance).toBe('undetermined');
    expect(r.coverage.deterministic).toBe('partial');
  });
  it('keeps executed unresolved evidence relevant after a later pass', () => {
    const r = single('MUST', 'ERROR');
    const complete = single().assessments[0]!; complete.id = 'later-pass'; r.assessments.push(complete);
    expect(validateReport(recompute(r)).valid).toBe(true);
    expect(r.summary.compliance).toBe('undetermined');
  });
  it('derives unknown and mixed coverage without adding overlapping counts', () => {
    const r = single(); const second = structuredClone(r.assessments[0]!); second.id = 'second'; second.scope.path = 'packages/second';
    second.status = 'NOT_EVALUATED'; second.evaluator.type = 'engine'; second.coverage = { status: 'none' }; second.limitations = [{ code: 'PENDING', message: 'Not run.' }];
    r.assessments.push(second); r.assessmentPlan.push({ ...r.assessmentPlan[0]!, scope: second.scope });
    expect(aggregateReport(r).coverage.deterministic).toBe('partial');
    second.coverage = { status: 'unknown' }; second.status = 'ERROR';
    expect(aggregateReport(r).coverage.deterministic).toBe('unknown');
  });
  it('checks snapshots against supplied definitions', () => {
    const r = report(); r.requirements[0]!.level = 'SHOULD';
    expect(codes(validateReport(r, { requirements: [syntax, semantic] }))).toContain('SNAPSHOT_MISMATCH');
    expect(validateReport(report()).warnings.some(w => w.code === 'CONTEXT_UNAVAILABLE')).toBe(true);
  });
});

describe('derived provenance and candidate resolution', () => {
  it('preserves unperformed source records while satisfying verification', () => {
    const r = derived(); const source = report();
    expect(validateReport(r, { original: source }).diagnostics).toEqual([]);
    expect(r.assessments).toContainEqual(source.assessments[2]);
    expect(r.summary.requirements).toEqual({ total: 2, passed: 1, failed: 1, unresolved: 0, notApplicable: 0 });
    expect(r.summary.findings.candidates).toBe(1);
    expect(r.coverage.semantic).toBe('complete');
  });
  it.each([
    ['source evidence edited', (r: DiagnosticReport) => { r.assessments[0]!.findings[0]!.message = 'changed'; }],
    ['source removed', (r: DiagnosticReport) => { r.assessments.shift(); }],
    ['version changed', (r: DiagnosticReport) => { r.versions.registry = '2.0.0'; }],
    ['scope changed', (r: DiagnosticReport) => { r.assessmentPlan[0]!.scope.path = 'packages/other'; }],
    ['discovery changed', (r: DiagnosticReport) => { r.discovery = {}; }],
    ['source ID reused', (r: DiagnosticReport) => { r.id = 'report-001'; }],
    ['wrong source ID', (r: DiagnosticReport) => { r.derivedFrom = 'unknown'; }],
    ['orphan candidate', (r: DiagnosticReport) => { r.candidateResolutions![0]!.candidateId = 'unknown'; }],
    ['orphan assessment', (r: DiagnosticReport) => { r.candidateResolutions![0]!.assessmentId = 'unknown'; }],
    ['duplicate disposition', (r: DiagnosticReport) => { r.candidateResolutions!.push(r.candidateResolutions![0]!); }],
    ['missing dismissal evidence', (r: DiagnosticReport) => { r.assessments[3]!.evidence = []; }],
    ['missing rationale', (r: DiagnosticReport) => { delete r.candidateResolutions![0]!.rationale; }],
    ['confirmed without finding', (r: DiagnosticReport) => { r.candidateResolutions![0]!.status = 'confirmed'; }],
    ['missing snapshot limitation', (r: DiagnosticReport) => { r.limitations.pop(); }]
  ] as const)('rejects %s', (_label, mutate) => {
    const r = derived(); mutate(r); expect(validateReport(r, { original: report() }).valid).toBe(false);
  });
  it('accepts confirmed and unresolved dispositions while preserving raw candidate counts', () => {
    const r = derived(); const a = r.assessments[3]!; a.status = 'FAIL';
    a.findings = [{ id: 'confirmed', kind: 'violation', severity: 'medium', message: 'Verified redundancy.', evidence: a.evidence, candidateId: 'finding-002' }];
    r.candidateResolutions![0] = { candidateId: 'finding-002', assessmentId: a.id, status: 'confirmed', findingId: 'confirmed' };
    expect(validateReport(recompute(r), { original: report() }).diagnostics).toEqual([]);
    expect(r.summary.findings).toEqual({ violations: 2, candidates: 1, observations: 0 });
    a.status = 'REVIEW_REQUIRED'; a.findings = []; a.limitations = [{ code: 'PENDING', message: 'Unresolved semantic context.' }];
    r.candidateResolutions![0] = { candidateId: 'finding-002', assessmentId: a.id, status: 'unresolved' };
    expect(validateReport(recompute(r), { original: report() }).valid).toBe(true);
    expect(r.summary.requirements.unresolved).toBe(1);
  });
  it('blocks unresolved candidates unless independently documented verification covers them', () => {
    const r = derived(); delete r.candidateResolutions;
    expect(aggregateReport(r).summary.requirements.unresolved).toBe(1);
    r.assessments[3]!.evidence.push({ type: 'semantic', description: 'Complete review covers this candidate.', code: 'CANDIDATE_COVERED', observed: 'finding-002' });
    expect(aggregateReport(r).summary.requirements.unresolved).toBe(0);
  });
  it('does not claim provenance preservation without the original', () => {
    const result = validateReport(derived());
    expect(result.valid).toBe(true);
    expect(result.warnings.some(w => w.code === 'PROVENANCE_UNVERIFIED')).toBe(true);
  });
});

describe('scalability', () => {
  it('aggregates and validates thousands of scopes in near-linear time', () => {
    const base = single();
    const [entry, result] = [base.assessmentPlan[0]!, base.assessments[0]!];
    base.assessmentPlan = []; base.assessments = [];
    for (let i = 0; i < 20_000; i++) {
      const scope = { type: 'file' as const, path: 'src/file-' + i + '.ts' };
      base.assessmentPlan.push({ ...entry, scope });
      base.assessments.push({ ...structuredClone(result), id: 'assessment-' + i, scope });
    }
    const started = performance.now();
    const r = recompute(base);
    expect(validateReport(r).diagnostics).toEqual([]);
    // The previous nested scans needed about 15 seconds for 4,000 scopes; indexed lookups take well under one second here.
    expect(performance.now() - started).toBeLessThan(10_000);
    expect(r.summary.compliance).toBe('compliant');
  });
});

describe('generation and bundled runtime integration', () => {
  it('verifies reproducible generation and fails on stale or missing checked-in output', () => {
    const temporary = mkdtempSync(join(tmpdir(), 'nes-contracts-'));
    const script = fileURLToPath(new URL('../scripts/contracts.mjs', import.meta.url));
    const output = join(temporary, 'generated');
    const run = (args: string[]): void => { execFileSync(process.execPath, [script, ...args, '--output-dir', output], { stdio: 'pipe' }); };
    try {
      cpSync(new URL('../src/generated/', import.meta.url), output, { recursive: true });
      run(['--check']);
      writeFileSync(join(output, 'obsolete.ts'), '// obsolete');
      expect(() => run(['--check'])).toThrow();
      run([]);
      run(['--check']);
      const target = join(output, 'assessment-result.ts');
      writeFileSync(target, readFileSync(target, 'utf8') + '\n// stale\n');
      expect(() => run(['--check'])).toThrow();
      run([]);
      run(['--check']);
      expect(readFileSync(target, 'utf8')).toBe(readFileSync(new URL('../src/generated/assessment-result.ts', import.meta.url), 'utf8'));
      rmSync(target);
      expect(() => run(['--check'])).toThrow();
    } finally { rmSync(temporary, { recursive: true, force: true }); }
  });
  it('defers schema loading until validation is requested', () => {
    const temporary = mkdtempSync(join(tmpdir(), 'nes-lazy-'));
    try {
      cpSync(new URL('../dist/', import.meta.url), join(temporary, 'dist'), { recursive: true });
      cpSync(new URL('../package.json', import.meta.url), join(temporary, 'package.json'));
      symlinkSync(fileURLToPath(new URL('../node_modules', import.meta.url)), join(temporary, 'node_modules'), 'dir');
      rmSync(join(temporary, 'dist/schemas'), { recursive: true });
      const built = pathToFileURL(join(temporary, 'dist/index.js')).href;
      const script = 'const core = await import(' + JSON.stringify(built) + '); if (!core.engineVersion) process.exit(1);'
        + ' try { core.validateStructure("engineering-requirement", {}); process.exit(2); } catch { process.exit(0); }';
      expect(() => execFileSync(process.execPath, ['--input-type=module', '-e', script], { cwd: tmpdir(), stdio: 'pipe' })).not.toThrow();
    } finally { rmSync(temporary, { recursive: true, force: true }); }
  });
  it('loads local schemas from built core without relying on repository schema paths', async () => {
    const built = new URL('../dist/index.js', import.meta.url);
    const script = 'import { validateStructure } from ' + JSON.stringify(built.href)
      + '; if (validateStructure("engineering-requirement", {}).valid) process.exit(1);';
    expect(() => execFileSync(process.execPath, ['--input-type=module', '-e', script], { cwd: tmpdir(), stdio: 'pipe' })).not.toThrow();
  });
});
