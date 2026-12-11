import type { EngineeringRequirement } from '../generated/engineering-requirement.js';
import type { AssessmentResult } from '../generated/assessment-result.js';
import type { DiagnosticReport } from '../generated/diagnostic-report.js';
import { validateStructure, parseContractYaml } from './structural.js';
import type { Validation, Diagnostic } from './structural.js';
import { aggregateIndexed, entryKey, indexReport, push, scopeKey, same } from './aggregation.js';
import type { ReportIndex } from './aggregation.js';

type Snapshot = DiagnosticReport['requirements'][number];
type Strategy = Snapshot['strategies'][number];
const issue = (path: string, code: string, message: string): Diagnostic => ({ path, code, message });
function unique(values: string[], path: string, diagnostics: Diagnostic[]): void {
  const seen = new Set<string>();
  values.forEach((value, index) => {
    if (seen.has(value)) diagnostics.push(issue(path + '/' + index, 'DUPLICATE', 'Duplicate identifier or entry: ' + value));
    seen.add(value);
  });
}
function strategyChecks(requirement: Snapshot, diagnostics: Diagnostic[], path: string): void {
  unique(requirement.strategies.map(s => s.id), path + '/strategies', diagnostics);
  if (!requirement.strategies.some(s => s.purpose === 'verification')) diagnostics.push(issue(path, 'VERIFICATION_REQUIRED', 'At least one verification strategy is required.'));
}

/** Registry context is supplied explicitly; absence is distinct from a broken reference. */
export function validateRequirement(input: unknown, registry?: readonly EngineeringRequirement[]): Validation<EngineeringRequirement> {
  const result = validateStructure('engineering-requirement', input);
  if (!result.value) return result;
  const requirement = result.value;
  strategyChecks({ id: requirement.id, level: requirement.level, strategies: requirement.assessment.strategies }, result.diagnostics, '/assessment');
  for (const replacement of requirement.lifecycle?.replacedBy ?? []) {
    if (replacement === requirement.id || (registry && !registry.some(r => r.id === replacement))) result.diagnostics.push(issue('/lifecycle/replacedBy', 'INVALID_REPLACEMENT', 'Replacement must resolve to a different requirement: ' + replacement));
    else if (!registry) result.warnings.push(issue('/lifecycle/replacedBy', 'CONTEXT_UNAVAILABLE', 'Replacement registry context was not supplied.'));
  }
  result.valid = !result.diagnostics.length;
  return result;
}

/** Check a structurally valid result against a trusted strategy definition. */
export function assessmentDiagnostics(a: AssessmentResult, strategy?: Strategy, requirement?: Snapshot): Diagnostic[] {
  const d: Diagnostic[] = [];
  const add = (path: string, code: string, message: string): void => { d.push(issue(path, code, message)); };
  const violations = a.findings.filter(f => f.kind === 'violation');
  const candidates = a.findings.filter(f => f.kind === 'candidate');
  const evidence = a.evidence.length + a.findings.reduce((n, f) => n + f.evidence.length, 0);
  const limitations = a.limitations?.length ?? 0;
  unique(a.findings.map(f => f.id), '/findings', d);
  if (!strategy) add('/strategyId', 'UNKNOWN_STRATEGY', 'Result references a strategy the requirement does not define.');
  if (a.status === 'PASS' && (a.coverage.status !== 'complete' || !evidence || violations.length || candidates.length || strategy?.purpose !== 'verification')) add('/status', 'INVALID_PASS', 'PASS requires evidenced complete verification without violations or candidates.');
  if (a.status === 'FAIL' && (!violations.length || strategy?.purpose !== 'verification')) add('/status', 'INVALID_FAIL', 'FAIL requires an evidenced verified violation.');
  if (violations.length && a.status !== 'FAIL') add('/findings', 'VIOLATION_STATUS', 'Confirmed violations require FAIL.');
  if (a.status === 'NOT_APPLICABLE' && (!evidence || violations.length || candidates.length)) add('/status', 'APPLICABILITY_EVIDENCE', 'Non-applicability requires proof and no violations/candidates.');
  if (a.status === 'NOT_EVALUATED' && (a.coverage.status !== 'none' || violations.length || !limitations)) add('/status', 'UNPERFORMED_REASON', 'Unperformed results require none coverage and a limitation.');
  if (a.status === 'ERROR' && !limitations) add('/limitations', 'ERROR_REASON', 'Execution errors require a limitation.');
  if (strategy?.purpose === 'candidate-discovery' && (['PASS', 'FAIL'].includes(a.status) || violations.length)) add('/status', 'DISCOVERY_CLAIM', 'Candidate discovery cannot establish compliance or violations.');
  if (strategy?.purpose === 'candidate-discovery' && a.status === 'REVIEW_REQUIRED' && !candidates.length && !limitations) add('/limitations', 'VERIFICATION_PENDING', 'Candidate-free discovery must explain pending verification.');
  if (strategy) {
    // The engine records unperformed work, operational errors and applicability it decided from a registered condition.
    const engineStatus = ['NOT_EVALUATED', 'ERROR', 'NOT_APPLICABLE'].includes(a.status);
    const allowed = strategy.type === 'semantic' ? ['human', 'agent'] : [strategy.type === 'heuristic' ? 'heuristic' : 'quality-gate'];
    if (!allowed.includes(a.evaluator.type) && !(a.evaluator.type === 'engine' && engineStatus)) add('/evaluator/type', 'EVALUATOR_MISMATCH', 'Evaluator does not match the strategy or execution state.');
  }
  const c = a.coverage;
  if (c.discovered !== undefined && c.evaluated !== undefined && c.excluded !== undefined) {
    const sum = c.evaluated + c.excluded;
    if (sum > c.discovered || (c.status === 'complete' && sum !== c.discovered)
      || (c.status === 'partial' && !(c.evaluated > 0 && sum < c.discovered))
      || (c.status === 'none' && c.evaluated !== 0)) add('/coverage', 'COVERAGE_COUNTS', 'Counts disagree with declared coverage.');
    if (c.excluded > 0 && !a.limitations?.some(l => l.code === 'EXCLUSION_REASON')) add('/coverage/excluded', 'EXCLUSION_REASON', 'Excluded units require an EXCLUSION_REASON limitation.');
  } else if (['complete', 'partial'].includes(c.status) && !evidence && !limitations) add('/coverage', 'COVERAGE_EXPLANATION', 'Uncounted coverage requires evidence or limitations.');
  for (const [i, f] of a.findings.entries()) {
    if (f.kind === 'violation' && !f.evidence.length) add('/findings/' + i + '/evidence', 'VIOLATION_EVIDENCE', 'A violation requires nonempty evidence.');
    const baseline = requirement?.severity ?? 'medium';
    if (requirement?.severity !== undefined && f.defaultSeverity !== undefined && f.defaultSeverity !== baseline) add('/findings/' + i + '/defaultSeverity', 'SEVERITY_BASELINE', 'Preserved default must match the canonical severity.');
    if ((f.defaultSeverity !== undefined && f.defaultSeverity !== f.severity && !f.severityRationale)
      || (requirement?.severity !== undefined && f.kind === 'violation' && f.severity !== baseline && (f.defaultSeverity !== baseline || !f.severityRationale))) add('/findings/' + i, 'SEVERITY_OVERRIDE', 'Overrides must retain canonical default severity and explain the change.');
    if (requirement?.level === 'MAY' && f.kind === 'violation' && !a.evidence.some(e => e.code === 'CONDITIONAL_OBLIGATION')) add('/findings/' + i, 'OPTIONAL_PRACTICE', 'MAY violations require evidence of an applicable conditional obligation.');
  }
  return d;
}
/**
 * Validate a result against the canonical requirement it assesses.
 *
 * @remarks
 * Status, evaluator and severity rules depend on the strategy definition, so the
 * requirement is mandatory; use {@link validateStructure} for shape-only checks.
 */
export function validateAssessment(input: unknown, requirement: EngineeringRequirement): Validation<AssessmentResult> {
  const result = validateStructure('assessment-result', input);
  if (result.value) {
    const snapshot = { id: requirement.id, level: requirement.level, strategies: requirement.assessment.strategies, severity: requirement.severity ?? 'medium' };
    if (requirement.id !== result.value.requirementId) result.diagnostics.push(issue('/requirementId', 'REQUIREMENT_MISMATCH', 'Result references a different requirement.'));
    const strategyId = result.value.strategyId;
    result.diagnostics.push(...assessmentDiagnostics(result.value, requirement.assessment.strategies.find(s => s.id === strategyId), snapshot));
  }
  result.valid = !result.diagnostics.length;
  return result;
}

export interface ReportContext {
  requirements?: readonly EngineeringRequirement[];
  original?: unknown;
}
/** Validate supplied declarations and cross-object integrity; never assert factual truth. */
export function validateReport(input: unknown, context: ReportContext = {}): Validation<DiagnosticReport> {
  const result = validateStructure('diagnostic-report', input);
  if (!result.value) return result;
  const r = result.value;
  const d = result.diagnostics;
  const add = (path: string, code: string, message: string): void => { d.push(issue(path, code, message)); };
  const index = indexReport(r);
  const canonicalById = new Map<string, EngineeringRequirement>();
  for (const canonical of context.requirements ?? []) if (!canonicalById.has(canonical.id)) canonicalById.set(canonical.id, canonical);
  unique(r.requirements.map(q => q.id), '/requirements', d);
  unique(r.assessmentPlan.map(entryKey), '/assessmentPlan', d);
  unique(r.assessments.map(a => a.id), '/assessments', d);
  unique(r.assessments.flatMap(a => a.findings.map(f => f.id)), '/assessments/findings', d);
  if (r.versions.registry === null && (r.execution.status === 'completed' || !r.limitations.some(l => l.code === 'REGISTRY_UNAVAILABLE'))) add('/versions/registry', 'REGISTRY_UNAVAILABLE', 'Missing registry requires incomplete execution and REGISTRY_UNAVAILABLE limitation.');
  if (r.versions.registry !== null && !r.versions.standards[r.doctor]) add('/versions/standards', 'STANDARD_VERSION', 'Resolved registry reports require the selected domain standard version.');
  if (!context.requirements) result.warnings.push(issue('/requirements', 'CONTEXT_UNAVAILABLE', 'Canonical snapshot agreement was not verified without registry requirements.'));
  for (const [i, q] of r.requirements.entries()) {
    strategyChecks(q, d, '/requirements/' + i);
    if (context.requirements) {
      const canonical = canonicalById.get(q.id);
      if (!canonical || canonical.level !== q.level || (q.severity !== undefined && (canonical.severity ?? 'medium') !== q.severity)
        || !same(canonical.assessment.strategies.map(({ id, type, purpose }) => ({ id, type, purpose })), q.strategies)) add('/requirements/' + i, 'SNAPSHOT_MISMATCH', 'Snapshot must agree with canonical registry requirement.');
    }
    const entries = index.plan.get(q.id) ?? [];
    const groups = new Map<string, typeof entries>();
    for (const entry of entries) push(groups, scopeKey(entry.scope), entry);
    const plannedStrategies = new Set(entries.map(p => p.strategyId));
    for (const strategy of q.strategies) if (!plannedStrategies.has(strategy.id)) add('/assessmentPlan', 'MISSING_STRATEGY', 'Every selected strategy requires a plan entry: ' + strategy.id);
    for (const group of groups.values()) {
      if (new Set(group.map(p => p.applicability)).size > 1) add('/assessmentPlan', 'APPLICABILITY_CONFLICT', 'Requirement applicability must agree across strategies for the same scope.');
      const groupStrategies = new Set(group.map(p => p.strategyId));
      for (const strategy of q.strategies.filter(s => s.purpose === 'verification')) if (!groupStrategies.has(strategy.id)) add('/assessmentPlan', 'MISSING_VERIFICATION', 'Every assessed scope requires all verification strategies.');
    }
  }
  // Contradictions are acknowledged through the structured requirement reference, never message text.
  const acknowledged = new Set(r.limitations.filter(l => l.code === 'CONTRADICTORY_RESULTS' && l.requirementId).map(l => l.requirementId));
  const planned = new Set<string>();
  for (const [i, p] of r.assessmentPlan.entries()) {
    const key = entryKey(p);
    planned.add(key);
    if (!index.requirements.get(p.requirementId)?.strategies.some(s => s.id === p.strategyId)) add('/assessmentPlan/' + i, 'UNKNOWN_STRATEGY', 'Plan must reference a selected requirement and strategy.');
    const results = index.results.get(key) ?? [];
    if (!results.length) add('/assessmentPlan/' + i, 'MISSING_RESULT', 'Every planned entry requires a result.');
    if (p.applicability === 'unknown' && results.some(a => !['NOT_EVALUATED', 'ERROR'].includes(a.status))) add('/assessmentPlan/' + i, 'UNKNOWN_APPLICABILITY', 'Unknown applicability cannot establish an evaluation outcome.');
    if (p.applicability === 'not_applicable' && results.some(a => a.status !== 'NOT_APPLICABLE')) add('/assessmentPlan/' + i, 'APPLICABILITY_MISMATCH', 'Confirmed non-applicability requires matching results.');
    if (p.applicability === 'applicable' && results.some(a => a.status === 'NOT_APPLICABLE')) add('/assessmentPlan/' + i, 'APPLICABILITY_MISMATCH', 'Result contradicts applicable plan.');
    if (results.some(a => a.status === 'PASS') && results.some(a => a.status === 'FAIL') && !acknowledged.has(p.requirementId)) add('/limitations', 'CONTRADICTION', 'Conflicting verification results require a CONTRADICTORY_RESULTS limitation whose requirementId names the requirement.');
  }
  for (const [i, a] of r.assessments.entries()) {
    if (!planned.has(entryKey(a))) add('/assessments/' + i, 'ORPHAN_RESULT', 'Result has no matching plan entry.');
    for (const [findingIndex, finding] of a.findings.entries()) if (finding.candidateId) {
      const source = index.candidateSources.get(finding.candidateId);
      if (!r.derivedFrom || !source || source.requirementId !== a.requirementId || scopeKey(source.scope) !== scopeKey(a.scope)) add('/assessments/' + i + '/findings/' + findingIndex, 'CANDIDATE_REFERENCE', 'Candidate link must resolve within the same derived requirement/scope.');
    }
    const q = index.requirements.get(a.requirementId);
    const canonical = canonicalById.get(a.requirementId);
    const baseline = q && canonical ? { ...q, severity: canonical.severity ?? 'medium' as const } : q;
    d.push(...assessmentDiagnostics(a, q?.strategies.find(s => s.id === a.strategyId), baseline).map(e => ({ ...e, path: '/assessments/' + i + e.path })));
  }
  if (!r.assessmentPlan.length && !r.limitations.some(l => ['NO_REQUIREMENTS_SELECTED', 'RESOLUTION_INCOMPLETE'].includes(l.code))) add('/assessmentPlan', 'EMPTY_PLAN', 'Empty plans require explicit selection or resolution explanation.');
  const computed = aggregateIndexed(r, index);
  if (!same(computed.summary, r.summary)) add('/summary', 'SUMMARY_MISMATCH', 'Summary disagrees with aggregation.');
  if (!same(computed.coverage, r.coverage)) add('/coverage', 'COVERAGE_MISMATCH', 'Coverage disagrees with aggregation.');
  const gaps = r.coverage.scopeDiscovery !== 'complete' || r.assessments.some(a => ['NOT_EVALUATED', 'ERROR', 'REVIEW_REQUIRED'].includes(a.status) || ['partial', 'unknown'].includes(a.coverage.status));
  if (gaps && !r.limitations.length) add('/limitations', 'REPORT_GAPS', 'Material discovery/evaluation gaps require report-wide limitations.');
  validateResolutions(r, index, context.original, d);
  if (r.derivedFrom) {
    if (!r.limitations.some(l => l.code === 'SNAPSHOT_UNVERIFIED')) add('/limitations', 'SNAPSHOT_UNVERIFIED', 'Document inability to verify project snapshot consistency.');
    if (!context.original) result.warnings.push(issue('/derivedFrom', 'PROVENANCE_UNVERIFIED', 'Original report unavailable; preservation was not verified.'));
    else {
      const original = validateReport(context.original);
      if (!original.valid || !original.value) add('/derivedFrom', 'INVALID_ORIGINAL', 'Supplied original report is invalid.');
      else {
        const o = original.value;
        if (r.id === o.id || r.derivedFrom !== o.id) add('/derivedFrom', 'DERIVED_ID', 'Derived report requires a new ID and the correct source ID.');
        for (const field of ['doctor', 'versions', 'project', 'discovery', 'requirements', 'assessmentPlan'] as const) if (!same(r[field], o[field])) add('/' + field, 'SOURCE_CHANGED', 'Derived report must preserve source ' + field + '.');
        if (r.coverage.scopeDiscovery !== o.coverage.scopeDiscovery) add('/coverage/scopeDiscovery', 'SOURCE_CHANGED', 'Source discovery coverage must be preserved.');
        const derivedById = new Map<string, AssessmentResult[]>();
        for (const a of r.assessments) push(derivedById, a.id, a);
        for (const a of o.assessments) if (!(derivedById.get(a.id) ?? []).some(b => same(a, b))) add('/assessments', 'SOURCE_CHANGED', 'Original assessment and evidence must remain unchanged: ' + a.id);
        for (const l of o.limitations) if (!r.limitations.some(b => same(l, b))) add('/limitations', 'SOURCE_CHANGED', 'Original limitations must be preserved.');
        for (const recommendation of o.recommendations ?? []) if (!r.recommendations?.some(b => same(recommendation, b))) add('/recommendations', 'SOURCE_CHANGED', 'Original recommendations must be preserved.');
        const derivedResolutions = new Map<string, NonNullable<DiagnosticReport['candidateResolutions']>>();
        for (const resolution of r.candidateResolutions ?? []) push(derivedResolutions, resolution.candidateId, resolution);
        for (const resolution of o.candidateResolutions ?? []) if (!(derivedResolutions.get(resolution.candidateId) ?? []).some(b => same(resolution, b))) add('/candidateResolutions', 'SOURCE_CHANGED', 'Original dispositions must be preserved.');
        const originalIds = new Set(o.assessments.map(a => a.id));
        for (const a of r.assessments.filter(a => !originalIds.has(a.id))) {
          const strategy = index.requirements.get(a.requirementId)?.strategies.find(s => s.id === a.strategyId);
          if (strategy?.type !== 'semantic') add('/assessments', 'DERIVED_STRATEGY', 'Enrichment adds semantic verification only; changed deterministic evidence needs a new assessment run.');
        }
      }
    }
  } else if (r.candidateResolutions?.length) add('/candidateResolutions', 'DERIVED_REQUIRED', 'Candidate dispositions require derivedFrom.');
  result.valid = !d.length;
  return result;
}

function validateResolutions(r: DiagnosticReport, index: ReportIndex, source: unknown, d: Diagnostic[]): void {
  const original = source ? validateStructure('diagnostic-report', source).value : undefined;
  const originalAssessments = new Set(original?.assessments.map(a => a.id));
  const originalCandidates = new Set(original?.assessments.flatMap(a => a.findings.filter(f => f.kind === 'candidate').map(f => f.id)));
  unique((r.candidateResolutions ?? []).map(c => c.candidateId), '/candidateResolutions', d);
  for (const [i, resolution] of (r.candidateResolutions ?? []).entries()) {
    const path = '/candidateResolutions/' + i;
    const candidateAssessment = index.candidateSources.get(resolution.candidateId);
    const verification = index.assessmentsById.get(resolution.assessmentId);
    const strategy = verification && index.requirements.get(verification.requirementId)?.strategies.find(s => s.id === verification.strategyId);
    if (!candidateAssessment || !verification || candidateAssessment.requirementId !== verification.requirementId
      || scopeKey(candidateAssessment.scope) !== scopeKey(verification.scope) || strategy?.purpose !== 'verification'
      || candidateAssessment.id === verification.id || originalAssessments.has(verification.id)) {
      d.push(issue(path, 'INVALID_RESOLUTION', 'Resolution requires an original candidate and a new verification in the same requirement/scope.'));
      continue;
    }
    if (original && !originalCandidates.has(resolution.candidateId)) d.push(issue(path, 'ORIGINAL_CANDIDATE', 'Candidate must exist in the supplied original.'));
    const finding = verification.findings.find(f => f.id === resolution.findingId);
    if (resolution.status === 'confirmed' && (!finding || finding.kind !== 'violation' || finding.candidateId !== resolution.candidateId || verification.status !== 'FAIL')) d.push(issue(path, 'CONFIRMATION_FINDING', 'Confirmation requires a new evidenced violation linked to the candidate.'));
    if (resolution.status === 'dismissed' && (!resolution.rationale || !verification.evidence.length || !['PASS', 'FAIL'].includes(verification.status))) d.push(issue(path, 'DISMISSAL_EVIDENCE', 'Dismissal requires completed verification, rationale and evidence.'));
    if (resolution.findingId && !finding) d.push(issue(path, 'ORPHAN_FINDING', 'Resolution finding must belong to the verification assessment.'));
  }
}

export interface CatalogDomain {
  catalog: unknown;
  /** Catalog-relative YAML filenames mapped to parsed documents or YAML text. */
  documents: Readonly<Record<string, unknown>>;
}
export interface CatalogValidation {
  valid: boolean;
  diagnostics: Diagnostic[];
  warnings: Diagnostic[];
  requirements: EngineeringRequirement[];
}
/**
 * Validate domain catalogs and the requirement documents they index, as one
 * supplied registry context, without filesystem or network access.
 */
export function validateCatalogs(domains: readonly CatalogDomain[], standardPaths?: readonly string[]): CatalogValidation {
  const diagnostics: Diagnostic[] = [];
  const warnings: Diagnostic[] = [];
  const requirements: EngineeringRequirement[] = [];
  const domainNames: string[] = [];
  const parsed: { requirement: EngineeringRequirement; path: string }[] = [];
  for (const [index, domain] of domains.entries()) {
    const path = '/domains/' + index;
    const raw = typeof domain.catalog === 'string' ? parseContractYaml(domain.catalog) : { value: domain.catalog, diagnostics: [], warnings: [] };
    diagnostics.push(...raw.diagnostics.map(e => ({ ...e, path: path + e.path })));
    if (raw.value === undefined) continue;
    const catalog = validateStructure('engineering-catalog', raw.value);
    diagnostics.push(...catalog.diagnostics.map(e => ({ ...e, path: path + e.path })));
    if (!catalog.value) continue;
    domainNames.push(catalog.value.id, ...(catalog.value.aliases ?? []));
    for (const file of catalog.value.requirements) {
      if (!Object.hasOwn(domain.documents, file)) { diagnostics.push(issue(path + '/requirements', 'MISSING_DOCUMENT', 'Missing catalog-relative requirement: ' + file)); continue; }
      const document = domain.documents[file];
      const rawRequirement = typeof document === 'string' ? parseContractYaml(document) : { value: document, diagnostics: [], warnings: [] };
      diagnostics.push(...rawRequirement.diagnostics.map(e => ({ ...e, path: path + '/' + file + e.path })));
      if (rawRequirement.value === undefined) continue;
      const checked = validateStructure('engineering-requirement', rawRequirement.value);
      diagnostics.push(...checked.diagnostics.map(e => ({ ...e, path: path + '/' + file + e.path })));
      if (checked.value) { requirements.push(checked.value); parsed.push({ requirement: checked.value, path: path + '/' + file }); }
    }
  }
  unique(domainNames, '/domains', diagnostics);
  unique(requirements.map(r => r.id), '/requirements', diagnostics);
  for (const { requirement, path } of parsed) {
    const checked = validateRequirement(requirement, requirements);
    diagnostics.push(...checked.diagnostics.map(e => ({ ...e, path: path + e.path })));
    for (const reference of requirement.references ?? []) if (reference.type === 'standard') {
      const target = reference.target.split('#')[0] ?? '';
      if (!standardPaths) warnings.push(issue(path + '/references', 'CONTEXT_UNAVAILABLE', 'Canonical standard paths were not supplied.'));
      else if (!standardPaths.includes(target)) diagnostics.push(issue(path + '/references', 'MISSING_REFERENCE', 'Missing canonical standard: ' + target));
    }
  }
  return { valid: !diagnostics.length, diagnostics, warnings, requirements };
}

/**
 * Select requirements for an assessment.
 *
 * @remarks
 * Default selection excludes deprecated requirements; explicit IDs preserve
 * history and may select deprecated ones. Unknown explicit IDs are reported
 * as diagnostics rather than silently ignored.
 */
export function selectRequirements(requirements: readonly EngineeringRequirement[], explicitIds?: readonly string[]): Validation<EngineeringRequirement[]> {
  if (!explicitIds) return { valid: true, value: requirements.filter(r => r.lifecycle?.status !== 'deprecated'), diagnostics: [], warnings: [] };
  const known = new Set(requirements.map(r => r.id));
  const diagnostics = explicitIds.flatMap((id, i) => known.has(id) ? [] : [issue('/' + i, 'UNKNOWN_REQUIREMENT', 'Unknown selected requirement: ' + id)]);
  if (diagnostics.length) return { valid: false, diagnostics, warnings: [] };
  const selected = new Set(explicitIds);
  return { valid: true, value: requirements.filter(r => selected.has(r.id)), diagnostics: [], warnings: [] };
}
