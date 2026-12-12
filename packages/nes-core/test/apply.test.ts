import { readFileSync } from 'node:fs';
import { mkdtemp, readFile, readdir, rm, symlink, link, writeFile, chmod, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { afterEach, expect, it, vi } from 'vitest';
import { applyPlan, parseContractYaml } from '../src/index.js';
import type { AdoptionPlan, ApplyPreview, EngineeringRequirement } from '../src/index.js';
import { plannedChange } from '../src/engine/plan.js';

vi.mock('node:fs/promises', async importOriginal => {
  const actual = await importOriginal<typeof import('node:fs/promises')>();
  return { ...actual, open: vi.fn(actual.open) };
});

const roots: string[] = [];
afterEach(async () => { vi.clearAllMocks(); for (const root of roots.splice(0)) await rm(root, { recursive: true, force: true }); });
async function setup() {
  const root = await mkdtemp(join(tmpdir(), 'nes-apply-')); roots.push(root);
  const home = await mkdtemp(join(tmpdir(), 'nes-home-')); roots.push(home);
  const plan = JSON.parse(readFileSync(new URL('fixtures/adoption-plan.json', import.meta.url), 'utf8')) as AdoptionPlan;
  const requirement = parseContractYaml(readFileSync(new URL('fixtures/syntax.yaml', import.meta.url), 'utf8')).value as EngineeringRequirement;
  const domain = { id: 'typescript', aliases: ['ts'], title: 'TypeScript', version: '1.0.0', registryVersion: '1.0.0', requirements: [requirement, parseContractYaml(readFileSync(new URL('fixtures/semantic.yaml', import.meta.url), 'utf8')).value as EngineeringRequirement] };
  const options = { project: root, home, domain, force: true, approve: vi.fn(async (preview: string, details: ApplyPreview) => Boolean(preview && details)) };
  return { root, home, plan, options };
}

it('previews exact diffs without writes and honors declined approval', async () => {
  const { root, plan, options } = await setup();
  plan.project.changes = [plannedChange('a.txt', null, 'new\n', ['TS-DOC-001'])!];
  expect(await applyPlan(plan, { ...options, dryRun: true })).toBe('previewed');
  expect(options.approve.mock.calls[0]?.[0]).toContain('+++ b/a.txt');
  expect(options.approve.mock.calls[0]?.[1].targets).toEqual([{ scope: 'project', root, changes: [expect.objectContaining({ path: 'a.txt', operation: 'create' })] }]);
  expect(await readdir(root)).toEqual([]);
  expect(await applyPlan(plan, { ...options, approve: async () => false })).toBe('declined');
  expect(await readdir(root)).toEqual([]);
});

it('groups shared destinations and detaches presentation data from approved writes', async () => {
  const { root, plan, options } = await setup();
  plan.project.changes = [plannedChange('a.txt', null, 'new\n', ['TS-DOC-001'])!];
  plan.selections = ['rule:codex'];
  plan.artifacts = [{ id: 'typescript', type: 'rule', host: 'codex', scope: 'project', plan: { ...plan.project, changes: [plannedChange('AGENTS.md', null, 'rules\n', ['TS-DOC-001'])!] } }];
  expect(await applyPlan(plan, { ...options, approve: async (text, preview) => {
    expect(text.match(/Destination:/g)).toHaveLength(1);
    expect(preview.targets).toHaveLength(1);
    expect(preview.targets[0]?.changes.map(change => change.path)).toEqual(['a.txt', 'AGENTS.md']);
    preview.targets[0]!.changes[0]!.path = 'tampered.txt';
    return true;
  } })).toBe('applied');
  expect((await readdir(root)).sort()).toEqual(['AGENTS.md', 'a.txt']);
});

it('applies project and user artifacts together, preserves mode and never runs instructions', async () => {
  const { root, home, plan, options } = await setup();
  await writeFile(join(root, 'a.txt'), 'old\r\n'); await chmod(join(root, 'a.txt'), 0o640);
  plan.project.changes = [plannedChange('a.txt', 'old\r\n', 'new\r\n', ['TS-DOC-001'])!];
  plan.project.instructions = [{ type: 'command', description: 'Never run this', command: 'touch forbidden' }];
  plan.selections = ['skill:codex'];
  plan.artifacts = [{ id: 'example', type: 'skill', host: 'codex', scope: 'user', plan: { ...plan.project, instructions: [], changes: [plannedChange('.agents/skills/example/SKILL.md', null, 'skill\n', ['TS-DOC-001'])!] } }];
  expect(await applyPlan(plan, options)).toBe('applied');
  expect(await readFile(join(root, 'a.txt'), 'utf8')).toBe('new\r\n');
  expect((await stat(join(root, 'a.txt'))).mode & 0o777).toBe(0o640);
  expect(await readFile(join(home, '.agents/skills/example/SKILL.md'), 'utf8')).toBe('skill\n');
  expect(await readdir(root)).toEqual(['a.txt']);
  await expect(applyPlan(plan, options)).rejects.toThrow('PRECONDITION_MISMATCH');
});

it('aborts every change when a precondition is stale, even with force', async () => {
  const { root, plan, options } = await setup();
  plan.project.changes = [plannedChange('a.txt', null, 'new\n', ['TS-DOC-001'])!, plannedChange('b.txt', 'old\n', 'new\n', ['TS-DOC-001'])!];
  await expect(applyPlan(plan, options)).rejects.toThrow('PRECONDITION_MISMATCH');
  expect(options.approve).not.toHaveBeenCalled(); expect(await readdir(root)).toEqual([]);
});

it('rechecks preconditions after confirmation', async () => {
  const { root, plan, options } = await setup();
  plan.project.changes = [plannedChange('a.txt', null, 'new\n', ['TS-DOC-001'])!];
  await expect(applyPlan(plan, { ...options, approve: async () => { await writeFile(join(root, 'a.txt'), 'concurrent\n'); return true; } })).rejects.toThrow('PRECONDITION_MISMATCH');
  expect(await readFile(join(root, 'a.txt'), 'utf8')).toBe('concurrent\n');
});

it('rejects symbolic links, Git metadata and shared physical destinations', async () => {
  const { root, home, plan, options } = await setup();
  await symlink(home, join(root, 'linked'));
  plan.project.changes = [plannedChange('linked/a.txt', null, 'new\n', ['TS-DOC-001'])!];
  await expect(applyPlan(plan, options)).rejects.toThrow('Unsupported plan destination');
  plan.project.changes = [plannedChange('.git/config', null, 'new\n', ['TS-DOC-001'])!];
  await expect(applyPlan(plan, options)).rejects.toThrow('Git metadata');
  plan.project.changes = [plannedChange('.agents/skills/example/SKILL.md', null, 'new\n', ['TS-DOC-001'])!];
  plan.selections = ['skill:codex'];
  plan.artifacts = [{ id: 'example', type: 'skill', host: 'codex', scope: 'user', plan: structuredClone(plan.project) }];
  await expect(applyPlan(plan, { ...options, home: root })).rejects.toThrow('Overlapping');
  expect(await readdir(home)).toEqual([]);
});

it('refuses non-Git and dirty projects unless force is explicit', async () => {
  const { root, plan, options } = await setup();
  await expect(applyPlan(plan, { ...options, force: false })).rejects.toThrow('clean Git');
  execFileSync('git', ['init', '-q'], { cwd: root });
  expect(await applyPlan(plan, { ...options, force: false })).toBe('applied');
  await writeFile(join(root, 'untracked'), 'dirty');
  await expect(applyPlan(plan, { ...options, force: false })).rejects.toThrow('clean Git');
});

it('refuses hard links and does not execute configured Git fsmonitor code', async () => {
  const { root, home, plan, options } = await setup();
  await writeFile(join(home, 'external'), 'outside\n');
  await link(join(home, 'external'), join(root, 'linked.txt'));
  plan.project.changes = [plannedChange('linked.txt', 'outside\n', 'modified\n', ['TS-DOC-001'])!];
  await expect(applyPlan(plan, options)).rejects.toThrow('Hard-linked');
  expect(await readFile(join(home, 'external'), 'utf8')).toBe('outside\n');
  await rm(join(root, 'linked.txt'));
  plan.project.changes = [];
  execFileSync('git', ['init', '-q'], { cwd: root });
  const hook = join(home, 'fsmonitor');
  await writeFile(hook, '#!/bin/sh\ntouch "' + join(home, 'executed') + '"\n');
  await chmod(hook, 0o755);
  execFileSync('git', ['config', 'core.fsmonitor', hook], { cwd: root });
  expect(await applyPlan(plan, { ...options, force: false })).toBe('applied');
  expect((await readdir(home)).sort()).toEqual(['external', 'fsmonitor']);
});

it('restores modified and deleted files and removes new directories after write failure', async () => {
  const { root, home, plan, options } = await setup();
  await writeFile(join(root, 'a.txt'), 'old\n'); await writeFile(join(root, 'b.txt'), 'delete\n');
  const deletion = plannedChange('b.txt', 'delete\n', 'unused\n', ['TS-DOC-001'])!;
  plan.project.changes = [plannedChange('a.txt', 'old\n', 'new\n', ['TS-DOC-001'])!,
    { path: deletion.path, operation: 'delete', before: deletion.before, reasons: deletion.reasons },
    plannedChange('nested/created.txt', null, 'new\n', ['TS-DOC-001'])!];
  plan.selections = ['skill:codex'];
  plan.artifacts = [{ id: 'example', type: 'skill', host: 'codex', scope: 'user', plan: { ...plan.project, changes: [plannedChange('.agents/skills/example/SKILL.md', null, 'skill\n', ['TS-DOC-001'])!] } }];
  const fs = await import('node:fs/promises');
  const original = await vi.importActual<typeof import('node:fs/promises')>('node:fs/promises');
  vi.mocked(fs.open).mockImplementation(async (...args) => {
    if (String(args[0]).endsWith('SKILL.md')) throw new Error('injected failure');
    return original.open(...args);
  });
  try { await expect(applyPlan(plan, options)).rejects.toThrow('Previous contents restored'); }
  finally { vi.mocked(fs.open).mockImplementation(original.open); }
  expect(await readFile(join(root, 'a.txt'), 'utf8')).toBe('old\n');
  expect(await readFile(join(root, 'b.txt'), 'utf8')).toBe('delete\n');
  expect((await readdir(root)).sort()).toEqual(['a.txt', 'b.txt']);
  expect(await readdir(home)).toEqual([]);
});
