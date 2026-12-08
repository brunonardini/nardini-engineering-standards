import { isDeepStrictEqual } from 'node:util';
import type { DiagnosticReport } from '../generated/diagnostic-report.js';
import type { AssessmentResult, Scope } from '../generated/assessment-result.js';

type Entry = DiagnosticReport['assessmentPlan'][number];
type Snapshot = DiagnosticReport['requirements'][number];
type Resolution = NonNullable<DiagnosticReport['candidateResolutions']>[number];
export const scopeKey = (scope: Scope): string => JSON.stringify([scope.type, scope.path, scope.symbol ?? null]);
export const entryKey = (entry: Pick<Entry, 'requirementId' | 'strategyId' | 'scope'>): string =>
  JSON.stringify([entry.requirementId, entry.strategyId, scopeKey(entry.scope)]);
export const same = (a: unknown, b: unknown): boolean => isDeepStrictEqual(a, b);

/** Retain completed contradictory results; supersede only scheduled unperformed records. */
export function effectiveResults(results: AssessmentResult[]): AssessmentResult[] {
  return results.some(a => a.status !== 'NOT_EVALUATED')
    ? results.filter(a => a.status !== 'NOT_EVALUATED')
    : results;
}

/** Append to a grouped index, preserving input order within each group. */
export function push<K, V>(map: Map<K, V[]>, key: K, value: V): void {
  const group = map.get(key);
  if (group) group.push(value);
  else map.set(key, [value]);
}

/** Keep the first value for a key, matching `Array.prototype.find` semantics on duplicates. */
function first<K, V>(map: Map<K, V>, key: K, value: V): void {
  if (!map.has(key)) map.set(key, value);
}

/**
 * Lookup tables shared by aggregation and report validation.
 *
 * @remarks
 * Reports can hold one plan entry per requirement, strategy and file, so every
 * cross-reference is resolved through these indexes instead of nested scans.
 * Duplicate identifiers are invalid and diagnosed separately; the indexes keep
 * the first occurrence so results match a linear search.
 */
export interface ReportIndex {
  requirements: Map<string, Snapshot>;
  /** Plan entries grouped by requirement ID. */
  plan: Map<string, Entry[]>;
  /** Assessments grouped by plan entry key. */
  results: Map<string, AssessmentResult[]>;
  /** Assessments grouped by requirement ID. */
  assessmentsByRequirement: Map<string, AssessmentResult[]>;
  assessmentsById: Map<string, AssessmentResult>;
  /** Assessment containing each candidate finding ID. */
  candidateSources: Map<string, AssessmentResult>;
  resolutions: Map<string, Resolution>;
  /** `[requirementId, scopeKey, candidateId]` keys documented as covered by complete verification. */
  coveredCandidates: Set<string>;
}

export function indexReport(report: DiagnosticReport): ReportIndex {
  const index: ReportIndex = {
    requirements: new Map(), plan: new Map(), results: new Map(), assessmentsByRequirement: new Map(),
    assessmentsById: new Map(), candidateSources: new Map(), resolutions: new Map(), coveredCandidates: new Set()
  };
  for (const requirement of report.requirements) first(index.requirements, requirement.id, requirement);
  for (const entry of report.assessmentPlan) push(index.plan, entry.requirementId, entry);
  for (const assessment of report.assessments) {
    push(index.results, entryKey(assessment), assessment);
    push(index.assessmentsByRequirement, assessment.requirementId, assessment);
    first(index.assessmentsById, assessment.id, assessment);
    for (const finding of assessment.findings) if (finding.kind === 'candidate') first(index.candidateSources, finding.id, assessment);
    if (assessment.status === 'PASS' && assessment.coverage.status === 'complete') {
      for (const evidence of assessment.evidence) if (evidence.code === 'CANDIDATE_COVERED' && typeof evidence.observed === 'string') {
        index.coveredCandidates.add(JSON.stringify([assessment.requirementId, scopeKey(assessment.scope), evidence.observed]));
      }
    }
  }
  for (const resolution of report.candidateResolutions ?? []) first(index.resolutions, resolution.candidateId, resolution);
  return index;
}

const hasStrategy = (requirement: Snapshot | undefined, strategyId: string, match: (s: Snapshot['strategies'][number]) => boolean): boolean =>
  requirement?.strategies.some(s => s.id === strategyId && match(s)) ?? false;

/** Recompute conclusions from validated declarations, never from supplied summary counts.
 * Scope discovery is a producer declaration, not filesystem verification.
 */
export function aggregateReport(report: DiagnosticReport): Pick<DiagnosticReport, 'summary' | 'coverage'> {
  return aggregateIndexed(report, indexReport(report));
}

/** Aggregate with a prebuilt index so report validation does not index twice. */
export function aggregateIndexed(report: DiagnosticReport, index: ReportIndex): Pick<DiagnosticReport, 'summary' | 'coverage'> {
  const entryResults = (entry: Entry): AssessmentResult[] => effectiveResults(index.results.get(entryKey(entry)) ?? []);
  const requirements = { total: report.requirements.length, passed: 0, failed: 0, notApplicable: 0, unresolved: 0 };
  const findings = { violations: 0, candidates: 0, observations: 0 };
  for (const assessment of report.assessments) for (const finding of assessment.findings) {
    if (finding.kind === 'violation') findings.violations++;
    if (finding.kind === 'candidate') findings.candidates++;
    if (finding.kind === 'observation') findings.observations++;
  }
  let mustFail = false;
  let mustUnresolved = false;
  let applicable = false;
  let unknownApplicability = false;
  for (const requirement of report.requirements) {
    const plan = index.plan.get(requirement.id) ?? [];
    const applicablePlan = plan.filter(p => p.applicability === 'applicable');
    applicable ||= applicablePlan.length > 0;
    unknownApplicability ||= plan.some(p => p.applicability === 'unknown');
    const verification = applicablePlan.filter(p => hasStrategy(requirement, p.strategyId, s => s.purpose === 'verification'));
    const failed = verification.some(p => entryResults(p).some(a => a.status === 'FAIL'));
    const pendingCandidate = (index.assessmentsByRequirement.get(requirement.id) ?? []).some(assessment => assessment.findings.some(finding => {
      if (finding.kind !== 'candidate') return false;
      const resolution = index.resolutions.get(finding.id);
      if (resolution && resolution.status !== 'unresolved') return false;
      // Explicit candidate links and substantive evidence document independent verification.
      return !index.coveredCandidates.has(JSON.stringify([requirement.id, scopeKey(assessment.scope), finding.id]));
    }));
    const unresolved = report.coverage.scopeDiscovery !== 'complete' || !plan.length || plan.some(p => p.applicability === 'unknown')
      || plan.filter(p => p.applicability === 'not_applicable').some(p => !entryResults(p).every(a => a.status === 'NOT_APPLICABLE'))
      || (applicablePlan.length > 0 && (!verification.length || verification.some(p => {
        const results = entryResults(p);
        return !results.length || results.some(a => a.status !== 'PASS' || a.coverage.status !== 'complete');
      }))) || pendingCandidate;
    if (failed) { requirements.failed++; mustFail ||= requirement.level === 'MUST'; }
    else if (unresolved) { requirements.unresolved++; mustUnresolved ||= requirement.level === 'MUST'; }
    else if (!applicablePlan.length) requirements.notApplicable++;
    else requirements.passed++;
  }
  const coverage: DiagnosticReport['coverage'] = {
    scopeDiscovery: report.coverage.scopeDiscovery,
    deterministic: 'not_applicable', heuristic: 'not_applicable', semantic: 'not_applicable'
  };
  for (const type of ['deterministic', 'heuristic', 'semantic'] as const) {
    const entries = report.assessmentPlan.filter(p => hasStrategy(index.requirements.get(p.requirementId), p.strategyId, s => s.type === type));
    const active = entries.filter(p => p.applicability === 'applicable');
    const unknown = entries.some(p => p.applicability === 'unknown');
    const statuses = active.map(p => {
      const results = entryResults(p);
      if (!results.length || results.some(a => a.coverage.status === 'unknown')) return 'unknown';
      if (results.every(a => a.coverage.status === 'complete')) return 'complete';
      if (results.every(a => a.coverage.status === 'none')) return 'none';
      return 'partial';
    });
    coverage[type] = unknown || statuses.includes('unknown') ? 'unknown'
      : !statuses.length ? 'not_applicable'
      : statuses.every(s => s === 'complete') ? 'complete'
      : statuses.every(s => s === 'none') ? 'none' : 'partial';
  }
  const compliance = mustFail ? 'non_compliant'
    : mustUnresolved || coverage.scopeDiscovery !== 'complete' || report.versions.registry === null ? 'undetermined'
    : !applicable ? unknownApplicability ? 'undetermined' : 'not_applicable' : 'compliant';
  return { summary: { compliance, requirements, findings }, coverage };
}
