import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { validateAdoptionPlan } from '../src/index.js';
import type { AdoptionPlan, Change } from '../src/index.js';

const fixture = (): AdoptionPlan => JSON.parse(readFileSync(new URL('fixtures/adoption-plan.json', import.meta.url), 'utf8')) as AdoptionPlan;
const change = (path: string, content = 'artifact\n'): Change => ({ path, operation: 'create', before: null, content,
  after: { sha256: createHash('sha256').update(content).digest('hex') }, reasons: [{ requirementId: 'TS-DOC-001' }] });

describe('Adoption Plan contract', () => {
  it('accepts the normative fixture without asserting that its violations were repaired', () => {
    const plan = fixture();
    expect(validateAdoptionPlan(plan).valid).toBe(true);
    expect(plan.report.summary.compliance).toBe('non_compliant');
    expect(plan.project.changes).toEqual([]);
  });
  it('rejects shared-scope collisions across project changes and artifact sections', () => {
    const plan = fixture();
    plan.selections = ['rule:codex'];
    plan.project.changes = [change('AGENTS.md')];
    plan.artifacts = [{ id: 'typescript', type: 'rule', host: 'codex', scope: 'project', plan: { ...plan.project, id: 'artifact-001', changes: [change('agents.md')] } }];
    const result = validateAdoptionPlan(plan);
    expect(result.valid).toBe(false);
    expect(result.diagnostics.some(d => d.code === 'CASE_COLLISION')).toBe(true);
  });
  it('rejects unselected artifacts and duplicate artifact targets', () => {
    const plan = fixture();
    const artifact = { id: 'example', type: 'skill' as const, host: 'codex' as const, scope: 'user' as const,
      plan: { ...plan.project, id: 'artifact-001', changes: [change('.agents/skills/example/SKILL.md')] } };
    plan.artifacts = [artifact, structuredClone(artifact)];
    expect(validateAdoptionPlan(plan).diagnostics.map(d => d.code)).toEqual(expect.arrayContaining(['ARTIFACT_SELECTION', 'DUPLICATE_ARTIFACT']));
  });
  it('does not accept unknown versions or instructions as artifact content', () => {
    const plan = fixture();
    Object.assign(plan, { schemaVersion: '99.0.0' });
    expect(validateAdoptionPlan(plan).diagnostics.map(d => d.code)).toContain('UNSUPPORTED_VERSION');
    const extra = fixture(); Object.assign(extra, { command: 'run-project-code' });
    expect(validateAdoptionPlan(extra).valid).toBe(false);
  });
  it('bounds content across sections even when each subordinate plan stays within its limit', () => {
    const plan = fixture();
    const content = 'x'.repeat(2 * 1_048_576);
    plan.project.changes = Array.from({ length: 16 }, (_, index) => change('file-' + index + '.txt', content));
    plan.selections = ['skill:codex'];
    plan.artifacts = [{ id: 'example', type: 'skill', host: 'codex', scope: 'user', plan: { ...plan.project, id: 'artifact-001', changes: [change('.agents/skills/example/SKILL.md')] } }];
    expect(validateAdoptionPlan(plan).diagnostics.map(d => d.code)).toContain('PLAN_TOO_LARGE');
  });
});
