import { randomUUID } from 'node:crypto';
import { lstat, readFile } from 'node:fs/promises';
import { join, resolve, relative, isAbsolute } from 'node:path';
import type { AdoptionPlan } from '../generated/adoption-plan.js';
import type { ChangePlan, Change } from '../generated/change-plan.js';
import type { DiagnosticReport } from '../generated/diagnostic-report.js';
import type { EngineeringRequirement } from '../generated/engineering-requirement.js';
import { parseContractJson, validateStructure } from '../contracts/structural.js';
import type { Validation } from '../contracts/structural.js';
import { MAX_PLAN_CONTENT_BYTES, sha256, validateChangePlan } from '../contracts/change-plan.js';
import { validateReport } from '../contracts/validation.js';
import { runDoctor } from './doctor.js';
import type { DoctorOptions } from './doctor.js';
import type { LoadedRegistry } from './registry.js';
import { UsageError } from './errors.js';
import { typescriptChoices, planTypeScript } from './typescript-plan.js';

export interface PlanChoice {
  id: string;
  title: string;
  /** Requirements that justify this optional part of adoption. */
  requirementIds: string[];
}

export interface PlanningContext extends DoctorOptions {
  registry: LoadedRegistry;
}

export interface PlanOptions extends PlanningContext {
  selections: readonly string[];
  /** Restrict library installation to explicit tooling package names. */
  libraryNames?: readonly string[];
  hostScope?: 'user' | 'project';
  /** Explicit home directory for user-scope artifact preconditions; never recorded in the plan. */
  home: string;
}

/**
 * Discover only choices whose individual proposals contain validated file changes.
 * Artifact discovery requires an explicit home and uses hostScope (default user).
 * Diagnosis and prospective destination reads remain read-only; no instruction runs.
 * @throws UsageError for unsupported domains or categories; diagnosis failures propagate.
 */
export async function preparePlan(context: PlanningContext & Partial<Pick<PlanOptions, 'home' | 'hostScope'>>): Promise<{ report: DiagnosticReport; choices: PlanChoice[] }> {
  if (context.domain.id !== 'typescript') throw new UsageError('Planning is not implemented for domain: ' + context.domain.id);
  const report = await runDoctor(context);
  const choices: PlanChoice[] = [];
  for (const choice of typescriptChoices(context, report)) {
    if ((choice.id.startsWith('skill:') || choice.id.startsWith('rule:')) && !context.home) continue;
    const proposal = await planTypeScript({ ...context, selections: [choice.id], home: context.home ?? context.project.root }, report);
    if (!proposal.project.changes.length && !proposal.artifacts.some(artifact => artifact.plan.changes.length)) continue;
    const checked = validateAdoptionPlan(proposal, context.domain.requirements);
    if (!checked.valid) throw new Error('Invalid planning choice: ' + choice.id + ': ' + checked.diagnostics.map(d => d.message).join('; '));
    choices.push(choice);
  }
  return { report, choices };
}

/**
 * Read a prospective destination without following links or writing anything.
 *
 * @throws Error when a destination is not a contained regular UTF-8 text file.
 */
export async function readPlanFile(root: string, path: string): Promise<string | null> {
  const destination = resolve(root, path);
  const rel = relative(resolve(root), destination);
  if (!rel || rel.startsWith('..') || isAbsolute(rel)) throw new Error('Unsafe plan destination: ' + path);
  let current = resolve(root);
  const rootStat = await lstat(current);
  if (!rootStat.isDirectory() || rootStat.isSymbolicLink()) throw new Error('Plan root must be a real directory.');
  const parts = path.split('/');
  for (const [index, part] of parts.entries()) {
    if (!part || part === '.' || part === '..' || part.includes('\\') || part.includes(':')) throw new Error('Unsafe plan path: ' + path);
    current = join(current, part);
    const stat = await lstat(current).catch((error: NodeJS.ErrnoException) => {
      if (error.code === 'ENOENT') return undefined;
      throw error;
    });
    if (!stat) return null;
    if (stat.isSymbolicLink() || (index < parts.length - 1 ? !stat.isDirectory() : !stat.isFile())) throw new Error('Unsupported plan destination: ' + path);
    if (index === parts.length - 1 && stat.nlink > 1) throw new Error('Hard-linked plan destination: ' + path);
    if (index === parts.length - 1 && stat.size > 2 * 1_048_576) throw new Error('Plan destination exceeds 2 MiB: ' + path);
  }
  const bytes = await readFile(destination);
  const text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
  if (text.includes('\0')) throw new Error('Binary plan destination: ' + path);
  return text;
}

/**
 * Build an in-memory adoption plan. Only the CLI writes the explicitly requested plan document.
 * @throws UsageError for unavailable choices, or Error when diagnosis or plan validation fails.
 */
export async function createPlan(options: PlanOptions, prepared?: Awaited<ReturnType<typeof preparePlan>>): Promise<AdoptionPlan> {
  if (options.domain.id !== 'typescript') throw new UsageError('Planning is not implemented for domain: ' + options.domain.id);
  const report = prepared?.report ?? await runDoctor(options);
  // Direct planning (including install) accepts known idempotent operations;
  // interactive callers pass the filtered, destination-specific choices.
  const choices = prepared?.choices ?? typescriptChoices(options, report);
  const unknown = options.selections.filter(id => !choices.some(choice => choice.id === id));
  if (unknown.length) throw new UsageError('Unknown or unavailable plan choice: ' + unknown.join(', '));
  const plan = await planTypeScript(options, report);
  const result = validateAdoptionPlan(plan, options.domain.requirements);
  if (!result.valid) throw new Error('Invalid adoption plan: ' + result.diagnostics.map(d => d.code + ': ' + d.message).join('; '));
  return plan;
}

/** Create a subordinate Change Plan without changing the published Change Plan v1 contract. */
export function changePlan(context: PlanningContext): ChangePlan {
  return { schemaVersion: '1.0.0', id: randomUUID(), kind: 'install', domain: context.domain.id,
    versions: { engine: context.engineVersion, registry: context.registry.version, standards: { [context.domain.id]: context.domain.version } },
    changes: [], instructions: [], limitations: [] };
}

/**
 * Omit no-op writes and bind final content to its precondition and canonical reasons.
 * @throws Error when a changed file has no canonical requirement justification.
 */
export function plannedChange(path: string, before: string | null, content: string, requirementIds: readonly string[]): Change | undefined {
  if (before === content) return undefined;
  const [first, ...rest] = [...new Set(requirementIds)];
  if (!first) throw new Error('Every planned change needs a canonical requirement.');
  return { path, operation: before === null ? 'create' : 'modify', before: before === null ? null : { sha256: sha256(before) },
    content, after: { sha256: sha256(content) }, reasons: [{ requirementId: first }, ...rest.map(requirementId => ({ requirementId }))] };
}

/** Validate every target independently and reject collisions across artifacts sharing the same scope. */
export function validateAdoptionPlan(input: unknown, requirements?: readonly EngineeringRequirement[]): Validation<AdoptionPlan> {
  const result = validateStructure('adoption-plan', input);
  if (!result.value) return result;
  const plan = result.value;
  const add = (path: string, code: string, message: string): void => { result.diagnostics.push({ path, code, message }); };
  const report = validateReport(plan.report, requirements ? { requirements } : {});
  result.diagnostics.push(...report.diagnostics.map(d => ({ ...d, path: '/report' + d.path })));
  result.warnings.push(...report.warnings.map(d => ({ ...d, path: '/report' + d.path })));
  if (plan.domain !== plan.report.doctor || plan.project.domain !== plan.domain) add('/domain', 'PLAN_DOMAIN', 'All plan sections must refer to the same domain.');
  const allowed = new Set(['TS-CMP-001', 'TS-CMP-002', 'TS-CMP-003', 'TS-CMP-004', 'TS-MOD-001', 'TS-MOD-002', 'TS-MOD-003', 'TS-LNT-001', 'TS-LNT-002', 'TS-LNT-003', 'TS-LNT-004']);
  const assessed = new Set(plan.report.requirements.map(requirement => requirement.id));
  for (const selection of plan.selections) {
    if (!(allowed.has(selection) && assessed.has(selection)) && !['libraries', 'skill:codex', 'skill:claude-code', 'rule:codex', 'rule:claude-code'].includes(selection)) add('/selections', 'UNKNOWN_SELECTION', 'Unknown or category-excluded plan selection: ' + selection);
  }
  const groups = new Map<string, Change[]>([['project', [...plan.project.changes]]]);
  const sections = [{ prefix: '/project', plan: plan.project }, ...plan.artifacts.map((artifact, index) => ({ prefix: '/artifacts/' + index + '/plan', plan: artifact.plan }))];
  const bytes = sections.flatMap(section => section.plan.changes).reduce((total, change) => total + Buffer.byteLength(change.content ?? ''), 0);
  if (bytes > MAX_PLAN_CONTENT_BYTES) add('/artifacts', 'PLAN_TOO_LARGE', 'Combined adoption content exceeds 32 MiB.');
  for (const section of sections) {
    const versions = section.plan.versions;
    const expected = plan.project.versions;
    const sameVersions = versions.engine === expected.engine && versions.registry === expected.registry &&
      Object.keys(versions.standards).length === Object.keys(expected.standards).length && Object.entries(versions.standards).every(([id, version]) => expected.standards[id] === version);
    if (section.plan.kind !== 'install' || section.plan.domain !== plan.domain || !sameVersions) add(section.prefix, 'PLAN_CONTEXT', 'Sections must be install Change Plans with identical domain and versions.');
    const checked = validateChangePlan(section.plan, requirements ? { requirements } : {});
    result.diagnostics.push(...checked.diagnostics.map(d => ({ ...d, path: section.prefix + d.path })));
    result.warnings.push(...checked.warnings.map(d => ({ ...d, path: section.prefix + d.path })));
  }
  if (plan.project.versions.engine !== plan.report.versions.engine || plan.project.versions.registry !== plan.report.versions.registry ||
    plan.project.versions.standards[plan.domain] !== plan.report.versions.standards[plan.domain]) add('/project/versions', 'PLAN_VERSIONS', 'Plan versions must match the diagnosis.');
  const artifactIds = new Set<string>();
  for (const [index, artifact] of plan.artifacts.entries()) {
    if (!plan.selections.includes(artifact.type + ':' + artifact.host)) add('/artifacts/' + index, 'ARTIFACT_SELECTION', 'Every artifact must have an explicit selection.');
    const key = artifact.host + ':' + artifact.scope + ':' + artifact.type + ':' + artifact.id;
    if (artifactIds.has(key)) add('/artifacts/' + index, 'DUPLICATE_ARTIFACT', 'Artifact targets must be unique.');
    artifactIds.add(key);
    const root = artifact.scope === 'project' ? 'project' : 'user';
    groups.set(root, [...(groups.get(root) ?? []), ...artifact.plan.changes]);
    const expected = artifact.type === 'skill'
      ? (artifact.host === 'codex' ? '.agents/skills/' : '.claude/skills/') + artifact.id + '/'
      : artifact.host === 'codex' ? 'AGENTS.md' : '.claude/rules/' + artifact.id + '.md';
    if (artifact.type === 'rule' && artifact.host === 'codex' && artifact.scope === 'user') add('/artifacts/' + index, 'ARTIFACT_TARGET', 'Codex user rules are not supported.');
    for (const change of artifact.plan.changes) {
      if (artifact.type === 'skill' ? !change.path.startsWith(expected) : change.path !== expected) add('/artifacts/' + index, 'ARTIFACT_TARGET', 'Artifact paths must stay in the declared host destination.');
    }
  }
  for (const [root, changes] of groups) {
    const combined = validateChangePlan({ ...plan.project, changes }, requirements ? { requirements } : {});
    result.diagnostics.push(...combined.diagnostics.map(d => ({ ...d, path: '/' + root + d.path })));
  }
  result.valid = result.diagnostics.length === 0;
  return result;
}

/**
 * Parse Registry tooling metadata as bounded data; package versions are never executable instructions.
 * @throws Error when metadata is missing, malformed or names unsupported packages.
 */
export function toolingVersions(registry: LoadedRegistry): Record<string, string> {
  const parsed = parseContractJson(registry.artifacts.get('standards/typescript/tooling.json') ?? '', { maxBytes: 16_384 });
  const value = parsed.value;
  const names = ['typescript', 'eslint', 'typescript-eslint', 'eslint-plugin-tsdoc'];
  if (!parsed.valid || !value || typeof value !== 'object' || Array.isArray(value) || Object.keys(value).length !== names.length ||
    !Object.entries(value).every(([name, version]) => names.includes(name) && typeof version === 'string' && /^\d+\.\d+\.\d+$/.test(version))) throw new Error('Invalid TypeScript tooling metadata.');
  return value as Record<string, string>;
}
