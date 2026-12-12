import { constants } from 'node:fs';
import { lstat, mkdir, open, rmdir, unlink } from 'node:fs/promises';
import { dirname, join, parse, relative, resolve, sep } from 'node:path';
import ignore from 'ignore';
import type { AdoptionPlan } from '../generated/adoption-plan.js';
import { readPlanFile, validateAdoptionPlan } from './plan.js';
import { UsageError } from './errors.js';

export interface PlanDocumentOptions {
  project: string;
  home: string;
  destination: string;
  /** Explicit approval to add the project-root /.nes/ ignore rule. */
  addToGitignore?: boolean;
}

/**
 * Check a prospective plan path without creating directories or following links.
 * Only the project's .nes directory is eligible for the optional ignore rule.
 * @throws Error for occupied paths, unsafe parents or unreadable ignore files.
 */
export async function inspectPlanDocument(project: string, destination: string): Promise<{ usesNesDirectory: boolean; ignored: boolean }> {
  const absolute = resolve(destination);
  const root = parse(absolute).root;
  const parts = relative(root, absolute).split(sep);
  let current = root;
  for (const [index, part] of parts.entries()) {
    if (!part || part.includes(':') || part.includes('\\') || /^\.git(?:[ .]|$)/i.test(part)) throw new Error('Unsafe plan output path: ' + destination);
    current = join(current, part);
    const stats = await lstat(current).catch((error: NodeJS.ErrnoException) => {
      if (error.code === 'ENOENT') return undefined;
      throw error;
    });
    if (!stats) continue;
    if (index === parts.length - 1) throw new Error('Plan output already exists: ' + absolute + '. Choose another destination with --output <path> or --directory <path>.');
    if (stats.isSymbolicLink() || !stats.isDirectory()) throw new Error('Unsafe plan output directory: ' + current);
  }
  const usesNesDirectory = relative(resolve(project), absolute).replaceAll('\\', '/').startsWith('.nes/');
  const before = usesNesDirectory ? await readPlanFile(project, '.gitignore') : null;
  return { usesNesDirectory, ignored: usesNesDirectory && ignore().add(before ?? '').ignores('.nes/') };
}

function appendNesRule(before: string | null): string {
  const text = before ?? '';
  const eol = text.includes('\r\n') ? '\r\n' : '\n';
  return text + (text && !text.endsWith('\n') ? eol : '') + '/.nes/' + (!text || text.endsWith('\n') ? eol : '');
}

/**
 * Save an owner-readable plan with exclusive creation and safe parent directories.
 * Optionally append /.nes/ to .gitignore with explicit caller approval. Never
 * stages files or applies any proposed project or user changes. Failures restore
 * the ignore file and remove the new plan and empty directories; restoration
 * failures are reported. Callers must prevent concurrent target edits.
 * @throws Error for invalid plans, unsafe or occupied destinations and failed
 * writes; UsageError when ignore approval targets a directory outside .nes.
 */
export async function writePlanDocument(plan: AdoptionPlan, options: PlanDocumentOptions): Promise<{ destination: string; gitignoreUpdated: boolean; ignored: boolean }> {
  const checked = validateAdoptionPlan(plan);
  if (!checked.valid) throw new Error('Invalid adoption plan document: ' + checked.diagnostics.map(d => d.message).join('; '));
  const destination = resolve(options.destination);
  const inspected = await inspectPlanDocument(options.project, destination);
  if (options.addToGitignore && !inspected.usesNesDirectory) throw new UsageError('--add-to-gitignore applies only to the project .nes directory.');
  const targets = [{ root: options.project, plan: plan.project }, ...plan.artifacts.map(artifact => ({ root: artifact.scope === 'user' ? options.home : options.project, plan: artifact.plan }))];
  const updateIgnore = Boolean(options.addToGitignore && !inspected.ignored);
  const key = (path: string): string => path.replaceAll('\\', '/').normalize('NFC').toLowerCase();
  const outputKey = key(destination);
  for (const target of targets) for (const change of target.plan.changes) {
    const path = key(resolve(target.root, change.path));
    if (path === outputKey || outputKey.startsWith(path + '/') || path.startsWith(outputKey + '/')) throw new UsageError('Plan output cannot overlap a planned destination.');
    if (updateIgnore && path === key(resolve(options.project, '.gitignore'))) throw new UsageError('The plan must not also change the approved .gitignore target.');
  }
  const content = JSON.stringify(plan, null, 2) + '\n';
  if (Buffer.byteLength(content) > 64 * 1_048_576) throw new Error('Plan document exceeds 64 MiB.');
  const before = updateIgnore ? await readPlanFile(options.project, '.gitignore') : null;
  const directories: string[] = [];
  let planCreated = false;
  let ignoreOpened = false;
  const ignorePath = resolve(options.project, '.gitignore');
  try {
    const missing: string[] = [];
    let directory = dirname(destination);
    while (!(await lstat(directory).catch((error: NodeJS.ErrnoException) => { if (error.code === 'ENOENT') return undefined; throw error; }))) {
      missing.unshift(directory); directory = dirname(directory);
    }
    for (const path of missing) { await mkdir(path, { mode: 0o700 }); directories.push(path); }
    await inspectPlanDocument(options.project, destination);
    const file = await open(destination, constants.O_NOFOLLOW | constants.O_CREAT | constants.O_EXCL | constants.O_WRONLY, 0o600);
    planCreated = true;
    try { await file.writeFile(content); } finally { await file.close(); }
    if (updateIgnore) {
      if (await readPlanFile(options.project, '.gitignore') !== before) throw new Error('.gitignore changed before the approved edit.');
      const file = await open(ignorePath, constants.O_NOFOLLOW | (before === null ? constants.O_CREAT | constants.O_EXCL | constants.O_WRONLY : constants.O_RDWR), 0o666);
      ignoreOpened = true;
      try { await file.truncate(0); await file.writeFile(appendNesRule(before)); } finally { await file.close(); }
    }
    return { destination, gitignoreUpdated: updateIgnore, ignored: inspected.ignored || updateIgnore };
  } catch (error) {
    const failures: string[] = [];
    if (ignoreOpened) {
      try {
        if (before === null) await unlink(ignorePath);
        else {
          const file = await open(ignorePath, constants.O_NOFOLLOW | constants.O_WRONLY | constants.O_TRUNC);
          try { await file.writeFile(before); } finally { await file.close(); }
        }
      } catch { failures.push(ignorePath); }
    }
    if (planCreated) { try { await unlink(destination); } catch { failures.push(destination); } }
    for (const path of directories.reverse()) { try { await rmdir(path); } catch { failures.push(path); } }
    throw new Error('Plan document write failed: ' + String(error) + (failures.length ? '. Restoration failed for: ' + failures.join(', ') : '. New files removed and previous ignore content preserved.'), { cause: error });
  }
}
