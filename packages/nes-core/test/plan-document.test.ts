import { constants, readFileSync } from 'node:fs';
import { link, mkdtemp, open, readFile, readdir, rm, stat, symlink, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, expect, it, vi } from 'vitest';
import { inspectPlanDocument, writePlanDocument } from '../src/index.js';
import type { AdoptionPlan } from '../src/index.js';
import { plannedChange } from '../src/engine/plan.js';

vi.mock('node:fs/promises', async importOriginal => {
  const actual = await importOriginal<typeof import('node:fs/promises')>();
  return { ...actual, open: vi.fn(actual.open) };
});
const temporary: string[] = [];
afterEach(async () => {
  const actual = await vi.importActual<typeof import('node:fs/promises')>('node:fs/promises');
  vi.mocked(open).mockImplementation(actual.open);
  for (const root of temporary.splice(0)) await rm(root, { recursive: true, force: true });
});
async function setup() {
  const project = await mkdtemp(join(tmpdir(), 'nes-document-')); temporary.push(project);
  const home = await mkdtemp(join(tmpdir(), 'nes-document-home-')); temporary.push(home);
  const plan = JSON.parse(readFileSync(new URL('fixtures/adoption-plan.json', import.meta.url), 'utf8')) as AdoptionPlan;
  return { project, home, plan, destination: join(project, '.nes', 'nes-typescript-plan.json') };
}

it('creates private parent directories and a private plan only, without applying proposals', async () => {
  const context = await setup();
  context.plan.project.changes = [plannedChange('tsconfig.json', null, '{}\n', ['TS-DOC-001'])!];
  expect(await inspectPlanDocument(context.project, context.destination)).toEqual({ usesNesDirectory: true, ignored: false });
  expect(await readdir(context.project)).toEqual([]);
  await writePlanDocument(context.plan, context);
  expect((await stat(context.destination)).mode & 0o777).toBe(0o600);
  expect((await stat(join(context.project, '.nes'))).mode & 0o777).toBe(0o700);
  expect(await readdir(context.project)).toEqual(['.nes']);
  expect(JSON.parse(await readFile(context.destination, 'utf8'))).toEqual(context.plan);
  await expect(writePlanDocument(context.plan, context)).rejects.toThrow('already exists');
});

it.each(['', '# Keep this comment\r\nnode_modules/\r\n', '# Keep without final newline'])('appends only the approved rule while preserving existing bytes and newline style: %j', async before => {
  const context = await setup();
  await writeFile(join(context.project, '.gitignore'), before);
  const saved = await writePlanDocument(context.plan, { ...context, addToGitignore: true });
  expect(saved.gitignoreUpdated).toBe(true); expect(saved.ignored).toBe(true);
  const content = await readFile(join(context.project, '.gitignore'), 'utf8');
  const eol = before.includes('\r\n') ? '\r\n' : '\n';
  expect(content).toBe(before + (before && !before.endsWith('\n') ? eol : '') + '/.nes/' + (!before || before.endsWith('\n') ? eol : ''));
});

it.each(['/.nes/\n', '.nes/\n', '.*/\n', '*\n'])('honors existing ignore patterns without duplicate edits: %j', async content => {
  const context = await setup();
  await writeFile(join(context.project, '.gitignore'), content);
  expect((await inspectPlanDocument(context.project, context.destination)).ignored).toBe(true);
  expect((await writePlanDocument(context.plan, { ...context, addToGitignore: true })).gitignoreUpdated).toBe(false);
  expect(await readFile(join(context.project, '.gitignore'), 'utf8')).toBe(content);
});

it('honors negations, requires explicit ignore approval and restricts it to the project .nes directory', async () => {
  const context = await setup();
  const before = '/.nes/\n!/.nes/\n';
  await writeFile(join(context.project, '.gitignore'), before);
  expect((await inspectPlanDocument(context.project, context.destination)).ignored).toBe(false);
  await writePlanDocument(context.plan, context);
  expect(await readFile(join(context.project, '.gitignore'), 'utf8')).toBe(before);
  await expect(writePlanDocument(context.plan, { ...context, destination: join(context.home, 'outside.json'), addToGitignore: true })).rejects.toThrow('--add-to-gitignore');
  expect(await readdir(context.home)).toEqual([]);
});

it('rejects symlinked directories and ignore files, hard links and overlap with proposed files', async () => {
  const context = await setup();
  await symlink(context.home, join(context.project, '.nes'));
  await expect(writePlanDocument(context.plan, context)).rejects.toThrow('Unsafe plan output directory');
  await rm(join(context.project, '.nes'));
  await writeFile(join(context.home, 'ignore'), 'keep\n');
  await symlink(join(context.home, 'ignore'), join(context.project, '.gitignore'));
  await expect(writePlanDocument(context.plan, { ...context, addToGitignore: true })).rejects.toThrow('Unsupported plan destination');
  await rm(join(context.project, '.gitignore'));
  await link(join(context.home, 'ignore'), join(context.project, '.gitignore'));
  await expect(writePlanDocument(context.plan, { ...context, addToGitignore: true })).rejects.toThrow('Hard-linked');
  await rm(join(context.project, '.gitignore'));
  context.plan.project.changes = [plannedChange('.NES', null, 'file\n', ['TS-DOC-001'])!];
  await expect(writePlanDocument(context.plan, context)).rejects.toThrow('overlap');
  expect(await readdir(context.project)).toEqual([]);
  expect(await readFile(join(context.home, 'ignore'), 'utf8')).toBe('keep\n');
});

it('restores ignore content and removes the plan and new directories after a partial ignore write failure', async () => {
  const context = await setup();
  const before = '# Keep\n';
  await writeFile(join(context.project, '.gitignore'), before);
  const actual = await vi.importActual<typeof import('node:fs/promises')>('node:fs/promises');
  vi.mocked(open).mockImplementation(async (...args) => {
    const file = await actual.open(...args);
    if (String(args[0]).endsWith('.gitignore') && typeof args[1] === 'number' && (args[1] & constants.O_RDWR)) {
      const write = file.writeFile.bind(file);
      vi.spyOn(file, 'writeFile').mockImplementationOnce(async () => { await write('partial'); throw new Error('injected failure'); });
    }
    return file;
  });
  await expect(writePlanDocument(context.plan, { ...context, addToGitignore: true })).rejects.toThrow('Plan document write failed');
  expect(await readFile(join(context.project, '.gitignore'), 'utf8')).toBe(before);
  expect(await readdir(context.project)).toEqual(['.gitignore']);
});
