import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { stripVTControlCharacters } from 'node:util';
import type { AdoptionPlan, Change } from '@nardini/nes-core';
import pc from 'picocolors';
import { describe, expect, it } from 'vitest';
import { renderApplyCommand, renderPlan } from '../src/render.js';

const fixture = (): AdoptionPlan => JSON.parse(readFileSync(new URL('../../nes-core/test/fixtures/adoption-plan.json', import.meta.url), 'utf8')) as AdoptionPlan;
const roots = { project: resolve('fixture-project'), user: resolve('fixture-home') };
const destination = resolve('nes-typescript-plan.json');
const change = (path: string, operation: Change['operation'] = 'create'): Change => ({ path, operation, before: null,
  content: 'PRIVATE FILE CONTENT MUST NOT APPEAR IN SUMMARY', reasons: [{ requirementId: 'TS-DOC-001' }] });

describe('plan presentation', () => {
  it('shows the saved file, totals and explicit scoped destinations without source content or diffs', () => {
    const plan = fixture();
    plan.selections = ['TS-CMP-001', 'skill:claude-code'];
    plan.project.changes = [change('tsconfig.json', 'modify')];
    plan.artifacts = [{ id: 'nes-doctor-typescript', type: 'skill', host: 'claude-code', scope: 'user',
      plan: { ...plan.project, changes: [change('.claude/skills/nes-doctor-typescript/SKILL.md')] } }];
    const output = renderPlan(plan, destination, roots, pc.createColors(false));
    expect(output).toContain('Plan saved\n  ' + destination);
    expect(output).toContain('2 choices selected | 2 file changes planned');
    expect(output).toContain('1 to create | 1 to modify | 0 to delete');
    expect(output).toContain('Claude Code | user scope');
    expect(output).toContain('WILL CREATE');
    expect(output).toContain('WILL MODIFY');
    expect(output).not.toContain('Agent artifacts');
    expect(output).toContain(resolve(roots.user, '.claude/skills/nes-doctor-typescript/SKILL.md'));
    expect(output).toContain(resolve(roots.project, 'tsconfig.json'));
    expect(output).not.toContain('PRIVATE FILE CONTENT');
    expect(output).not.toContain('--- /dev/null');
    expect(output).toContain('No planned changes were applied.');
  });
  it('presents the requested section order and keeps follow-up instructions within review notes', () => {
    const plan = fixture();
    plan.project.limitations = [{ code: 'REVIEW', message: 'Review this configuration.' }];
    plan.project.instructions = [{ type: 'manual', description: 'Install the selected dependencies.' }];
    const output = renderPlan(plan, destination, roots, pc.createColors(false));
    const headings = ['Planned changes', 'Project', 'Summary', 'Plan saved', 'Review notes'];
    const positions = headings.map(heading => output.indexOf('\n' + heading + '\n'));
    expect(positions.every(position => position >= 0)).toBe(true);
    expect(positions).toEqual([...positions].sort((a, b) => a - b));
    expect(output.indexOf('Follow-up after application:')).toBeGreaterThan(positions.at(-1)!);
    expect(output).toContain('Install the selected dependencies.');
  });
  it('groups repeated review notes while retaining the affected requirement IDs and other warnings', () => {
    const plan = fixture();
    plan.project.limitations = [
      { code: 'DEPENDENCY_VERSION_PRESERVED', message: 'Dependency A preserved.' },
      { code: 'DEPENDENCY_VERSION_PRESERVED', message: 'Dependency B preserved.' },
      { code: 'DOCUMENTATION_REVIEW_REQUIRED', message: 'Review documentation.', requirementId: 'TS-DOC-004' },
      { code: 'DOCUMENTATION_REVIEW_REQUIRED', message: 'Review documentation.', requirementId: 'TS-DOC-005' },
      { code: 'DOCUMENTATION_REVIEW_REQUIRED', message: 'Review documentation.', requirementId: 'TS-DOC-005' },
      { code: 'ARTIFACT_CONFLICT', message: 'Existing instructions are preserved.' }
    ];
    const output = renderPlan(plan, destination, roots, pc.createColors(false));
    expect(output).toContain('2 existing dependency declarations preserved');
    expect(output.match(/Source documentation needs review/g)).toHaveLength(1);
    expect(output).toContain('TS-DOC-004, TS-DOC-005');
    expect(output).toContain('Existing instructions are preserved.');
    expect(output).toContain('No project file changes.');
  });
  it('uses styling only through the supplied color policy, with the same readable plain text', () => {
    const plan = fixture();
    plan.project.changes = [change('tsconfig.json')];
    const plain = renderPlan(plan, destination, roots, pc.createColors(false));
    const styled = renderPlan(plan, destination, roots, pc.createColors(true));
    expect(styled).toContain('\u001b[');
    expect(plain).not.toContain('\u001b[');
    expect(stripVTControlCharacters(styled)).toBe(plain);
    const command = 'nes apply "reviewed plan.json" --registry "local registry"';
    const callToAction = renderApplyCommand(plan, command, pc.createColors(true));
    expect(callToAction).toContain(pc.createColors(true).bold(pc.createColors(true).cyan(command)));
    expect(stripVTControlCharacters(callToAction)).toBe('Next step: review and apply the plan\n\n' + command + '\n\nLists the files and asks for confirmation before making changes. Use --diff to inspect the full diff.\n\n');
    expect(renderApplyCommand(plan, command, pc.createColors(false))).toBe(stripVTControlCharacters(callToAction));
  });
  it('bounds long file lists and highlights planned deletions', () => {
    const plan = fixture();
    plan.project.changes = Array.from({ length: 12 }, (_, index) => change('file-' + index + '.ts', index === 0 ? 'delete' : 'create'));
    const output = renderPlan(plan, destination, roots, pc.createColors(false));
    expect(output).toContain('WILL DELETE');
    expect(output).toContain('1 to delete');
    expect(output).toContain('4 more files in the saved plan.');
    expect(output).not.toContain('file-11.ts');
  });
});
