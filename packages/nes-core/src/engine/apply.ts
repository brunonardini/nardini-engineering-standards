import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { constants } from 'node:fs';
import { lstat, mkdir, open, realpath, rmdir, unlink } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import type { AdoptionPlan } from '../generated/adoption-plan.js';
import type { ChangePlan, Instruction } from '../generated/change-plan.js';
import type { Limitation } from '../generated/assessment-result.js';
import type { ChangeDiff } from '../contracts/change-plan.js';
import { diffChangePlan, validateChangePlan } from '../contracts/change-plan.js';
import { parseContractJson } from '../contracts/structural.js';
import { createPlan, readPlanFile, toolingVersions, validateAdoptionPlan } from './plan.js';
import type { PlanOptions, PlanningContext } from './plan.js';
import { UsageError } from './errors.js';

const git = promisify(execFile);

export interface ApplyOptions {
  project: string;
  home: string;
  domain: PlanningContext['domain'];
  /** Explicitly accept dirty or non-Git project state; path and hash checks still apply. */
  force?: boolean;
  dryRun?: boolean;
  /** Receives the legacy text preview and detached presentation data before any write. Return false to decline. */
  approve: (preview: string, details: ApplyPreview) => Promise<boolean>;
}

/** Validated application preview; instructions are data and must never be executed. */
export interface ApplyPreview {
  domain: string;
  targets: { scope: 'project' | 'user'; root: string; changes: ChangeDiff[] }[];
  instructions: Instruction[];
  limitations: Limitation[];
}

interface Target { scope: 'project' | 'user'; root: string; plan: ChangePlan; files: Record<string, string | null> }

/** Refuse dirty projects without running hooks, project tools or Git fsmonitor commands. */
async function checkGit(root: string, force?: boolean): Promise<void> {
  if (force) return;
  try {
    const { stdout } = await git('git', ['-c', 'core.fsmonitor=false', '-c', 'core.untrackedCache=false', 'status', '--porcelain=v1', '--untracked-files=all', '--ignore-submodules=none'], {
      cwd: root, encoding: 'utf8', maxBuffer: 4 * 1_048_576,
      env: { ...process.env, GIT_OPTIONAL_LOCKS: '0', GIT_DIR: undefined, GIT_WORK_TREE: undefined, GIT_INDEX_FILE: undefined, GIT_COMMON_DIR: undefined }
    });
    if (stdout.length) throw new Error('dirty');
  } catch {
    throw new Error('Application requires a clean Git working tree. Review changes or explicitly accept the risk with --force.');
  }
}

async function inspect(target: Target): Promise<void> {
  target.files = Object.create(null) as Record<string, string | null>;
  for (const change of target.plan.changes) {
    // A plan must never mutate repository metadata, including nested worktrees.
    if (change.path.split('/').some(part => /^\.git(?:[ .]|$)/i.test(part))) throw new Error('Git metadata is not an application target: ' + change.path);
    target.files[change.path] = await readPlanFile(target.root, change.path);
    if (target.files[change.path] !== null && (await lstat(join(target.root, change.path))).nlink > 1) throw new Error('Hard-linked application target: ' + change.path);
  }
  const checked = validateChangePlan(target.plan, { currentFiles: target.files });
  if (!checked.valid) throw new Error(checked.diagnostics.map(d => d.code + ': ' + d.message).join('; '));
}

/**
 * Validate, preview and apply a TypeScript Adoption Plan as one operation.
 * Instructions are returned as data and never executed. All preconditions are
 * checked again after approval; force never bypasses validation or containment.
 * @throws Error on invalid plans, unsafe roots, stale files or failed writes.
 * Write failures restore prior contents and remove created directories; rollback
 * failures are reported explicitly. Callers must prevent concurrent target edits.
 */
export async function applyPlan(input: unknown, options: ApplyOptions): Promise<'applied' | 'previewed' | 'declined'> {
  const checked = validateAdoptionPlan(input, options.domain.requirements);
  if (!checked.valid || !checked.value) throw new Error('Invalid adoption plan: ' + checked.diagnostics.map(d => d.code + ': ' + d.message).join('; '));
  // Detach from mutable caller data before awaiting confirmation.
  const plan: AdoptionPlan = structuredClone(checked.value);
  if (plan.domain !== 'typescript' || options.domain.id !== plan.domain) throw new UsageError('Application supports TypeScript plans only.');
  const targets: Target[] = [{ scope: 'project', root: resolve(options.project), plan: plan.project, files: {} },
    ...plan.artifacts.map(artifact => ({ scope: artifact.scope, root: resolve(artifact.scope === 'user' ? options.home : options.project), plan: artifact.plan, files: {} }))];
  const physical = new Set<string>();
  for (const target of targets) {
    const root = await realpath(target.root);
    if (root !== target.root) throw new Error('Application roots must not traverse symbolic links: ' + target.root);
    for (const change of target.plan.changes) {
      const path = resolve(root, change.path).replaceAll('\\', '/').normalize('NFC').toLowerCase();
      for (const other of physical) if (path === other || path.startsWith(other + '/') || other.startsWith(path + '/')) throw new Error('Overlapping application destinations: ' + path);
      physical.add(path);
    }
    await inspect(target);
  }
  await checkGit(resolve(options.project), options.force);
  const grouped = new Map<string, ApplyPreview['targets'][number]>();
  for (const target of targets) {
    if (!target.plan.changes.length) continue;
    const key = JSON.stringify([target.scope, target.root]);
    const group = grouped.get(key) ?? { scope: target.scope, root: target.root, changes: [] };
    group.changes.push(...diffChangePlan(target.plan, target.files));
    grouped.set(key, group);
  }
  const details: ApplyPreview = {
    domain: plan.domain, targets: [...grouped.values()],
    instructions: targets.flatMap(target => target.plan.instructions),
    limitations: targets.flatMap(target => target.plan.limitations ?? [])
  };
  const preview = details.targets.map(target => 'Destination: ' + target.root + '\n' + target.changes.map(file => file.diff).join('')).join('\n') +
    '\nReview notes and instructions (never executed):\n' + targets.flatMap(target => [
      ...target.plan.instructions.map(instruction => instruction.description + (instruction.type === 'command' ? '\n' + instruction.command : '')),
      ...(target.plan.limitations ?? []).map(limitation => limitation.code + ': ' + limitation.message)
    ]).join('\n') + '\n';
  const approved = await options.approve(preview, structuredClone(details));
  if (options.dryRun) return 'previewed';
  if (!approved) return 'declined';
  await checkGit(resolve(options.project), options.force);
  for (const target of targets) await inspect(target);
  const written: { path: string; before: string | null; mode: number }[] = [];
  const directories: string[] = [];
  try {
    for (const target of targets) for (const change of target.plan.changes) {
      // Recheck containment immediately before each mutation.
      await readPlanFile(target.root, change.path);
      const path = join(target.root, change.path);
      const parents: string[] = [];
      let parent = dirname(path);
      while (parent !== target.root) { parents.unshift(parent); parent = dirname(parent); }
      for (const directory of parents) {
        try { await mkdir(directory); directories.push(directory); }
        catch (error) { if ((error as NodeJS.ErrnoException).code !== 'EEXIST') throw error; }
      }
      await readPlanFile(target.root, change.path);
      const before = target.files[change.path] ?? null;
      const mode = before === null ? 0o666 : (await lstat(path)).mode;
      if (change.operation === 'delete') {
        await unlink(path);
        written.push({ path, before, mode });
      } else {
        const file = await open(path, constants.O_NOFOLLOW | (change.operation === 'create' ? constants.O_WRONLY | constants.O_CREAT | constants.O_EXCL : constants.O_RDWR));
        written.push({ path, before, mode });
        try { await file.truncate(0); await file.writeFile(change.content!); } finally { await file.close(); }
      }
    }
  } catch (error) {
    const failures: string[] = [];
    for (const file of written.reverse()) {
      try {
        if (file.before === null) await unlink(file.path);
        else {
          const handle = await open(file.path, constants.O_NOFOLLOW | constants.O_WRONLY | constants.O_CREAT | constants.O_TRUNC, file.mode);
          try { await handle.writeFile(file.before); } finally { await handle.close(); }
        }
      } catch { failures.push(file.path); }
    }
    for (const directory of directories.reverse()) {
      try { await rmdir(directory); } catch { failures.push(directory); }
    }
    throw new Error('Application failed: ' + String(error) + (failures.length ? '. Restoration failed for: ' + failures.join(', ') : '. Previous contents restored.'), { cause: error });
  }
  return 'applied';
}

/**
 * Read a plan as bounded UTF-8 data without evaluating any embedded instruction.
 * @throws Error for unreadable, oversized, malformed or non-UTF-8 plan files.
 */
export async function readAdoptionPlan(path: string): Promise<unknown> {
  const file = await open(path, 'r');
  try {
    const stats = await file.stat();
    const limit = 64 * 1_048_576;
    if (!stats.isFile() || stats.size > limit) throw new Error('Plan must be a regular file of at most 64 MiB.');
    const chunks: Buffer[] = [];
    let total = 0;
    for (;;) {
      const chunk = Buffer.alloc(Math.min(65_536, limit + 1 - total));
      const { bytesRead } = await file.read(chunk);
      if (!bytesRead) break;
      total += bytesRead;
      if (total > limit) throw new Error('Plan exceeds 64 MiB.');
      chunks.push(chunk.subarray(0, bytesRead));
    }
    const parsed = parseContractJson(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.concat(chunks)));
    if (!parsed.valid) throw new Error('Invalid plan JSON: ' + parsed.diagnostics.map(d => d.message).join('; '));
    return parsed.value;
  } finally { await file.close(); }
}

/**
 * Plan exactly one supported Registry artifact, sharing adoption planning safeguards.
 * @throws UsageError for unknown artifacts or unsupported targets; Registry,
 * project-reading and plan-validation failures propagate without writing files.
 */
export async function createInstallPlan(context: PlanningContext, options: {
  type: string; id: string; host: 'codex' | 'claude-code'; scope: 'user' | 'project'; home: string;
}): Promise<AdoptionPlan> {
  let selection: string;
  if (options.type === 'skill' && options.id === 'nes-doctor-typescript' && context.registry.artifacts.has('skills/' + options.id + '/SKILL.md')) selection = 'skill:' + options.host;
  else if (options.type === 'rule' && options.id === 'typescript' && context.registry.artifacts.has('rules/typescript/README.md')) selection = 'rule:' + options.host;
  else if (options.type === 'library' && Object.hasOwn(toolingVersions(context.registry), options.id)) selection = 'libraries';
  else throw new UsageError('Unknown install artifact: ' + options.type + ' ' + options.id);
  if (options.type === 'rule' && options.host === 'codex' && options.scope === 'user') throw new UsageError('Codex rules require --scope project.');
  const planOptions: PlanOptions = { ...context, selections: [selection], hostScope: options.scope, home: options.home,
    ...(options.type === 'library' ? { libraryNames: [options.id] } : {}) };
  return createPlan(planOptions);
}
