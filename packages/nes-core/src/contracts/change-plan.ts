import { createHash } from 'node:crypto';
import type { ChangePlan, Change } from '../generated/change-plan.js';
import type { DiagnosticReport } from '../generated/diagnostic-report.js';
import type { EngineeringRequirement } from '../generated/engineering-requirement.js';
import { validateStructure } from './structural.js';
import type { Diagnostic, Validation } from './structural.js';

/** Largest UTF-8 content a single change may carry. */
export const MAX_CHANGE_BYTES = 2 * 1_048_576;
/** Largest combined UTF-8 content of all changes in one plan. */
export const MAX_PLAN_CONTENT_BYTES = 32 * 1_048_576;

/**
 * Optional context that lets the validator verify references and preconditions.
 *
 * @remarks
 * Every rule that depends on missing context is reported as a warning stating
 * what was not verified; it is never treated as satisfied.
 */
export interface ChangePlanContext {
  /** Canonical requirements from the resolved Registry. */
  requirements?: readonly EngineeringRequirement[];
  /** The Diagnostic Report a `fix` plan was derived from. */
  sourceReport?: unknown;
  /**
   * Current project files keyed by plan path: UTF-8 content, or `null` when the
   * file does not exist. Paths absent from the map are treated as unknown.
   */
  currentFiles?: Readonly<Record<string, string | null>>;
}

const issue = (path: string, code: string, message: string): Diagnostic => ({ path, code, message });
export const sha256 = (content: string): string => createHash('sha256').update(content, 'utf8').digest('hex');

/** Unpaired UTF-16 surrogates cannot be encoded as UTF-8 without altering content. */
const LONE_SURROGATE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;

type LineEndings = 'lf' | 'crlf' | 'mixed' | 'none';
function lineEndings(text: string): LineEndings {
  const crlf = text.split('\r\n').length - 1;
  const lf = text.split('\n').length - 1 - crlf;
  if (!crlf && !lf) return 'none';
  if (crlf && lf) return 'mixed';
  return crlf ? 'crlf' : 'lf';
}

function changeDiagnostics(change: Change, at: string, d: Diagnostic[]): void {
  const add = (path: string, code: string, message: string): void => { d.push(issue(at + path, code, message)); };
  if (change.operation === 'create' && change.before !== null) add('/before', 'CREATE_PRECONDITION', 'A create requires before: null; the file must not exist.');
  if (change.operation !== 'create' && change.before === null) add('/before', 'MISSING_PRECONDITION', 'Modifications and deletions require the prior file hash.');
  if (change.operation === 'delete') {
    if (change.content !== undefined || change.after !== undefined) add('', 'DELETE_CONTENT', 'A delete carries no content or after hash.');
    return;
  }
  if (change.content === undefined || change.after === undefined) { add('', 'MISSING_CONTENT', 'Creates and modifications require content and its after hash.'); return; }
  if (LONE_SURROGATE.test(change.content)) { add('/content', 'NOT_UTF8', 'Content must be well-formed Unicode text.'); return; }
  if (change.content.includes('\0')) add('/content', 'BINARY_CONTENT', 'Binary content is not supported.');
  if (Buffer.byteLength(change.content) > MAX_CHANGE_BYTES) add('/content', 'CONTENT_TOO_LARGE', 'Content exceeds the ' + MAX_CHANGE_BYTES + '-byte limit per change.');
  if (sha256(change.content) !== change.after.sha256) add('/after/sha256', 'CONTENT_HASH', 'The after hash does not match the content.');
  if (change.operation === 'modify' && change.before?.sha256 === change.after.sha256) add('', 'NO_OP_CHANGE', 'A modification must change the file; conforming projects produce empty plans.');
}

/** Validate a Change Plan: structure, operation semantics, traceability and, with context, references and preconditions. */
export function validateChangePlan(input: unknown, context: ChangePlanContext = {}): Validation<ChangePlan> {
  const result = validateStructure('change-plan', input);
  if (!result.value) return result;
  const plan = result.value;
  const d = result.diagnostics;
  const w = result.warnings;
  const add = (path: string, code: string, message: string): void => { d.push(issue(path, code, message)); };

  if (!plan.versions.standards[plan.domain]) add('/versions/standards', 'STANDARD_VERSION', 'Plans require the version of their domain standard.');
  if (plan.kind === 'fix' && !plan.source) add('/source', 'MISSING_SOURCE', 'Fix plans require the source report ID.');
  if (plan.kind === 'install' && plan.source) add('/source', 'UNEXPECTED_SOURCE', 'Install plans are not derived from a report.');

  const exact = new Set<string>();
  const folded = new Map<string, string>();
  let totalBytes = 0;
  for (const [i, change] of plan.changes.entries()) {
    const at = '/changes/' + i;
    changeDiagnostics(change, at, d);
    totalBytes += change.content === undefined ? 0 : Buffer.byteLength(change.content);
    if (exact.has(change.path)) add(at + '/path', 'DUPLICATE_PATH', 'Each path may change only once: ' + change.path);
    else {
      const key = change.path.normalize('NFC').toLowerCase();
      const other = folded.get(key);
      if (other !== undefined) add(at + '/path', 'CASE_COLLISION', 'Paths collide on case-insensitive filesystems: ' + other + ', ' + change.path);
      folded.set(key, change.path);
    }
    exact.add(change.path);
    for (const [j, reason] of change.reasons.entries()) {
      const rp = at + '/reasons/' + j;
      if (plan.kind === 'fix' && (!reason.fixId || !reason.findingId)) add(rp, 'FIX_REASON', 'Fix reasons require fixId and findingId.');
      if (plan.kind === 'install' && (reason.fixId || reason.findingId)) add(rp, 'INSTALL_REASON', 'Install reasons reference requirements only.');
    }
  }
  // A path cannot be both a file and the directory of another changed file.
  const paths = [...exact].sort();
  for (const path of paths) {
    const descendant = paths.find(other => other.startsWith(path + '/'));
    if (descendant) add('/changes', 'PATH_CONFLICT', 'A changed file cannot also be a directory of another change: ' + path + ', ' + descendant);
  }
  if (totalBytes > MAX_PLAN_CONTENT_BYTES) add('/changes', 'PLAN_TOO_LARGE', 'Combined content exceeds the ' + MAX_PLAN_CONTENT_BYTES + '-byte plan limit.');

  verifyRequirements(plan, context.requirements, d, w);
  verifySource(plan, context.sourceReport, d, w);
  verifyCurrentFiles(plan, context.currentFiles, d, w);
  result.valid = !d.length;
  return result;
}

function verifyRequirements(plan: ChangePlan, requirements: ChangePlanContext['requirements'], d: Diagnostic[], w: Diagnostic[]): void {
  if (!requirements) {
    if (plan.changes.length) w.push(issue('/changes', 'CONTEXT_UNAVAILABLE', 'Requirement references were not verified without canonical requirements.'));
    return;
  }
  const known = new Set(requirements.map(r => r.id));
  for (const [i, change] of plan.changes.entries()) for (const [j, reason] of change.reasons.entries()) {
    if (!known.has(reason.requirementId)) d.push(issue('/changes/' + i + '/reasons/' + j + '/requirementId', 'UNKNOWN_REQUIREMENT', 'Unknown requirement: ' + reason.requirementId));
  }
}

function verifySource(plan: ChangePlan, source: unknown, d: Diagnostic[], w: Diagnostic[]): void {
  if (plan.kind !== 'fix' || !plan.source) return;
  if (source === undefined) { w.push(issue('/source', 'SOURCE_UNVERIFIED', 'Fix references were not verified without the source report.')); return; }
  const report = validateStructure('diagnostic-report', source).value;
  if (!report) { d.push(issue('/source', 'INVALID_SOURCE', 'The supplied source report is invalid.')); return; }
  if (report.id !== plan.source.reportId) { d.push(issue('/source/reportId', 'SOURCE_MISMATCH', 'The supplied report is not the plan source.')); return; }
  const findings = new Map<string, { finding: DiagnosticReport['assessments'][number]['findings'][number]; requirementId: string }>();
  for (const assessment of report.assessments) for (const finding of assessment.findings) {
    if (!findings.has(finding.id)) findings.set(finding.id, { finding, requirementId: assessment.requirementId });
  }
  for (const [i, change] of plan.changes.entries()) for (const [j, reason] of change.reasons.entries()) {
    if (!reason.findingId) continue;
    const match = findings.get(reason.findingId);
    if (!match || match.requirementId !== reason.requirementId || match.finding.remediation?.type !== 'automatic' || match.finding.remediation.fixId !== reason.fixId) {
      d.push(issue('/changes/' + i + '/reasons/' + j, 'UNKNOWN_FINDING', 'The source report has no automatic remediation matching this requirement, finding and fixId.'));
    }
  }
}

function verifyCurrentFiles(plan: ChangePlan, files: ChangePlanContext['currentFiles'], d: Diagnostic[], w: Diagnostic[]): void {
  for (const [i, change] of plan.changes.entries()) {
    const at = '/changes/' + i;
    if (!files || !Object.hasOwn(files, change.path)) {
      if (change.operation === 'modify') w.push(issue(at, 'LINE_ENDINGS_UNVERIFIED', 'Line-ending preservation was not verified without the current file: ' + change.path));
      continue;
    }
    const current = files[change.path] ?? null;
    if (change.operation === 'create' ? current !== null : current === null || sha256(current) !== change.before?.sha256) {
      d.push(issue(at + '/before', 'PRECONDITION_MISMATCH', 'The current file does not match the plan precondition: ' + change.path));
      continue;
    }
    if (change.operation !== 'modify' || current === null || change.content === undefined) continue;
    const style = lineEndings(current);
    const next = lineEndings(change.content);
    if ((style === 'lf' || style === 'crlf') && next !== 'none' && next !== style) d.push(issue(at + '/content', 'LINE_ENDINGS_CHANGED', 'Modifications must keep the file line-ending style (' + style + ').'));
    if (current.length && change.content.length && current.endsWith('\n') !== change.content.endsWith('\n')) d.push(issue(at + '/content', 'FINAL_NEWLINE_CHANGED', 'Modifications must keep the presence or absence of a final newline.'));
  }
}

/** One file of a rendered plan; `operation` lets presenters highlight deletions. */
export interface ChangeDiff {
  path: string;
  operation: Change['operation'];
  /** Unified diff with three lines of context. */
  diff: string;
}

/** Beyond this edit distance a whole-file replacement is shown, bounding time and memory. */
const MAX_EDIT_DISTANCE = 4000;
const CONTEXT = 3;

function splitLines(text: string): string[] {
  return text === '' ? [] : text.split(/(?<=\n)/);
}

type Edit = { op: ' ' | '-' | '+'; line: string };

/** Myers O(ND) line diff; returns null when the edit distance exceeds the bound. */
function myers(a: string[], b: string[]): Edit[] | null {
  const max = Math.min(a.length + b.length, MAX_EDIT_DISTANCE);
  const offset = max + 1;
  const v = new Int32Array(2 * max + 3);
  // trace[d] holds the furthest x per diagonal before step d.
  const trace: Int32Array[] = [];
  for (let d = 0; d <= max; d++) {
    trace.push(v.slice());
    for (let k = -d; k <= d; k += 2) {
      let x = k === -d || (k !== d && v[offset + k - 1]! < v[offset + k + 1]!) ? v[offset + k + 1]! : v[offset + k - 1]! + 1;
      let y = x - k;
      while (x < a.length && y < b.length && a[x] === b[y]) { x++; y++; }
      v[offset + k] = x;
      if (x >= a.length && y >= b.length) return backtrack(a, b, trace, offset);
    }
  }
  return null;
}

function backtrack(a: string[], b: string[], trace: Int32Array[], offset: number): Edit[] {
  const edits: Edit[] = [];
  let x = a.length;
  let y = b.length;
  for (let d = trace.length - 1; d >= 0; d--) {
    const v = trace[d]!;
    const k = x - y;
    const prevK = k === -d || (k !== d && v[offset + k - 1]! < v[offset + k + 1]!) ? k + 1 : k - 1;
    const prevX = d === 0 ? 0 : v[offset + prevK]!;
    const prevY = d === 0 ? 0 : prevX - prevK;
    while (x > prevX && y > prevY) { x--; y--; edits.push({ op: ' ', line: a[x]! }); }
    if (d > 0) {
      if (x === prevX) { y--; edits.push({ op: '+', line: b[y]! }); }
      else { x--; edits.push({ op: '-', line: a[x]! }); }
    }
  }
  return edits.reverse();
}

function renderLine(edit: Edit): string {
  return edit.op + edit.line.replace(/\r?\n$/, '') + (edit.line.endsWith('\n') ? '' : '\n\\ No newline at end of file');
}

function hunks(edits: Edit[]): string[] {
  const output: string[] = [];
  let i = 0;
  while (i < edits.length) {
    if (edits[i]!.op === ' ') { i++; continue; }
    const start = Math.max(0, i - CONTEXT);
    let end = i;
    // Extend the hunk while the next change is within twice the context distance.
    for (;;) {
      while (end < edits.length && edits[end]!.op !== ' ') end++;
      let gap = end;
      while (gap < edits.length && edits[gap]!.op === ' ') gap++;
      if (gap < edits.length && gap - end <= 2 * CONTEXT) { end = gap; continue; }
      end = Math.min(edits.length, end + CONTEXT);
      break;
    }
    const before = edits.slice(0, start).filter(e => e.op !== '+').length;
    const after = edits.slice(0, start).filter(e => e.op !== '-').length;
    const slice = edits.slice(start, end);
    const oldCount = slice.filter(e => e.op !== '+').length;
    const newCount = slice.filter(e => e.op !== '-').length;
    output.push('@@ -' + (oldCount ? before + 1 : before) + ',' + oldCount + ' +' + (newCount ? after + 1 : after) + ',' + newCount + ' @@');
    output.push(...slice.map(renderLine));
    i = end;
  }
  return output;
}

/**
 * Derive the deterministic unified diff shown before a plan is applied.
 *
 * @remarks
 * Pure: the caller supplies current contents for modified and deleted paths.
 * The plan itself carries only final contents and hashes.
 */
export function diffChangePlan(plan: ChangePlan, currentFiles: Readonly<Record<string, string | null>>): ChangeDiff[] {
  return plan.changes.map(change => {
    const current = Object.hasOwn(currentFiles, change.path) ? currentFiles[change.path] ?? null : null;
    if (change.operation !== 'create' && current === null) throw new Error('Current content is required to render ' + change.operation + ': ' + change.path);
    const a = splitLines(change.operation === 'create' ? '' : current ?? '');
    const b = splitLines(change.operation === 'delete' ? '' : change.content ?? '');
    const edits = myers(a, b) ?? [...a.map(line => ({ op: '-' as const, line })), ...b.map(line => ({ op: '+' as const, line }))];
    const header = change.operation === 'create' ? ['new file', '--- /dev/null', '+++ b/' + change.path]
      : change.operation === 'delete' ? ['deleted file', '--- a/' + change.path, '+++ /dev/null']
      : ['--- a/' + change.path, '+++ b/' + change.path];
    return { path: change.path, operation: change.operation, diff: [...header, ...hunks(edits)].join('\n') + '\n' };
  });
}
