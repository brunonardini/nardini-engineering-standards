import { randomUUID } from 'node:crypto';
import type { AssessmentResult, Coverage, Evidence, Limitation, Location } from '../generated/assessment-result.js';
import type { DiagnosticReport } from '../generated/diagnostic-report.js';
import type { EngineeringRequirement, Strategy } from '../generated/engineering-requirement.js';
import type { AssessmentStatus } from '../contracts/types.js';
import { aggregateReport } from '../contracts/aggregation.js';
import { selectRequirements, validateAssessment, validateReport } from '../contracts/validation.js';
import { UsageError } from './errors.js';
import type { ProjectSnapshot } from './project.js';
import type { DomainDefinition } from './registry.js';

export type Applicability = 'applicable' | 'not_applicable' | 'unknown';

export interface ConditionResult {
  applicability: Applicability;
  /** Required for `not_applicable`: why the requirement does not apply. */
  evidence: Evidence[];
}

/** A registered applicability condition, such as `project.has-typescript`. */
export type Condition = (project: ProjectSnapshot) => ConditionResult;

export interface CheckFinding {
  kind: 'violation' | 'candidate' | 'observation';
  message: string;
  location?: Location;
  evidence: Evidence[];
}

/**
 * What a check observed. The engine adds identifiers, scope, evaluator
 * provenance, canonical severity and recommendations, then validates the
 * resulting Assessment Result before accepting it.
 */
export interface CheckOutcome {
  status: AssessmentStatus;
  findings: CheckFinding[];
  evidence: Evidence[];
  coverage: Coverage;
  limitations?: Limitation[];
}

export interface CheckContext {
  project: ProjectSnapshot;
  requirement: EngineeringRequirement;
  strategy: Strategy;
}

/** A registered deterministic or heuristic check, identified by a strategy's `check` ID. */
export interface Check {
  version: string;
  run(context: CheckContext): CheckOutcome | Promise<CheckOutcome>;
}

/**
 * Trusted checks and conditions compiled into the engine distribution.
 *
 * @remarks
 * Registry content only names checks and conditions; it can never supply
 * executable code. Unknown names produce unresolved results, never passes.
 */
export interface GatePack {
  checks: Readonly<Record<string, Check>>;
  conditions: Readonly<Record<string, Condition>>;
}

export interface DoctorOptions {
  project: ProjectSnapshot;
  domain: DomainDefinition;
  gates: GatePack;
  engineVersion: string;
  /** Restrict selection to these requirement categories; unknown categories are usage errors. */
  categories?: readonly string[];
  startedAt?: Date;
}

const SCOPE = { type: 'repository', path: '.' } as const;

/**
 * Assess a project against a domain and return a validated Diagnostic Report.
 *
 * @remarks
 * Read-only: checks receive a snapshot and never write. Semantic strategies are
 * recorded as `NOT_EVALUATED` for agents or humans to complete in a derived
 * report.
 *
 * @throws UsageError when a category is unknown.
 * @throws Error when the produced report fails validation, which indicates an
 * engine or gate defect rather than a project problem.
 */
export async function runDoctor(options: DoctorOptions): Promise<DiagnosticReport> {
  const { domain, gates, project } = options;
  const startedAt = options.startedAt ?? new Date();
  const started = performance.now();
  let selected = selectRequirements(domain.requirements).value ?? [];
  if (options.categories?.length) {
    const known = [...new Set(domain.requirements.map(r => r.category))].sort();
    const unknown = options.categories.filter(c => !known.includes(c));
    if (unknown.length) throw new UsageError('Unknown category: ' + unknown.join(', ') + '. Available: ' + known.join(', ') + '.');
    selected = selected.filter(r => options.categories!.includes(r.category));
  }

  const engine = { type: 'engine', id: 'nes-core', version: options.engineVersion } as const;
  const conditionResults = new Map<string, ConditionResult>();
  const plan: DiagnosticReport['assessmentPlan'] = [];
  const assessments: AssessmentResult[] = [];
  let findingCount = 0;

  const base = (requirement: EngineeringRequirement, strategy: Strategy) => ({
    schemaVersion: '1.0.0' as const, id: 'assessment-' + (assessments.length + 1),
    requirementId: requirement.id, strategyId: strategy.id, scope: { ...SCOPE }
  });
  const unperformed = (requirement: EngineeringRequirement, strategy: Strategy, status: 'NOT_EVALUATED' | 'ERROR', code: string, message: string): AssessmentResult => ({
    ...base(requirement, strategy), status, evaluator: engine, findings: [], evidence: [],
    coverage: { status: status === 'ERROR' ? 'unknown' : 'none' }, limitations: [{ code, message, requirementId: requirement.id }]
  });

  async function assess(requirement: EngineeringRequirement, strategy: Strategy, condition: ConditionResult, conditionKnown: boolean): Promise<AssessmentResult> {
    if (condition.applicability === 'unknown') {
      return conditionKnown
        ? unperformed(requirement, strategy, 'NOT_EVALUATED', 'APPLICABILITY_UNKNOWN', 'Applicability could not be established.')
        : unperformed(requirement, strategy, 'NOT_EVALUATED', 'CONDITION_UNAVAILABLE', 'No registered condition: ' + requirement.applicability?.condition);
    }
    if (condition.applicability === 'not_applicable') {
      return { ...base(requirement, strategy), status: 'NOT_APPLICABLE', evaluator: engine, findings: [], coverage: { status: 'none' },
        evidence: condition.evidence.length ? condition.evidence : [{ type: 'execution', description: 'The applicability condition was not met.' }] };
    }
    if (strategy.type === 'semantic') {
      return unperformed(requirement, strategy, 'NOT_EVALUATED', 'SEMANTIC_REVIEW_REQUIRED', 'Semantic verification requires an agent or human review.');
    }
    const check = strategy.check ? gates.checks[strategy.check] : undefined;
    if (!strategy.check || !check) {
      return unperformed(requirement, strategy, 'NOT_EVALUATED', 'CHECK_UNAVAILABLE', 'No registered check: ' + (strategy.check ?? 'none'));
    }
    let outcome: CheckOutcome;
    try {
      outcome = await check.run({ project, requirement, strategy });
    } catch (error) {
      return unperformed(requirement, strategy, 'ERROR', 'CHECK_ERROR', strategy.check + ' failed: ' + (error instanceof Error ? error.message : String(error)));
    }
    const result: AssessmentResult = {
      ...base(requirement, strategy), status: outcome.status,
      evaluator: { type: strategy.type === 'heuristic' ? 'heuristic' : 'quality-gate', id: strategy.check, version: check.version },
      findings: outcome.findings.map(finding => ({
        id: 'finding-' + (++findingCount), kind: finding.kind, severity: requirement.severity ?? 'medium', message: finding.message,
        ...(finding.location ? { location: finding.location } : {}), evidence: finding.evidence,
        ...(requirement.recommendation ? { recommendation: requirement.recommendation } : {})
      })),
      evidence: outcome.evidence, coverage: outcome.coverage,
      ...(outcome.limitations?.length ? { limitations: outcome.limitations } : {})
    };
    // A gate defect must never become a fabricated conclusion.
    const checked = validateAssessment(result, requirement);
    if (!checked.valid) {
      findingCount -= result.findings.length;
      return unperformed(requirement, strategy, 'ERROR', 'GATE_RESULT_INVALID', strategy.check + ' produced an invalid result: ' + checked.diagnostics.map(d => d.code).join(', '));
    }
    return result;
  }

  for (const requirement of selected) {
    const conditionId = requirement.applicability?.condition;
    const registered = conditionId === undefined || Object.hasOwn(gates.conditions, conditionId);
    let condition: ConditionResult = { applicability: 'applicable', evidence: [] };
    if (conditionId !== undefined) {
      if (!registered) condition = { applicability: 'unknown', evidence: [] };
      else {
        let cached = conditionResults.get(conditionId);
        if (!cached) {
          try { cached = gates.conditions[conditionId]!(project); } catch { cached = { applicability: 'unknown', evidence: [] }; }
          conditionResults.set(conditionId, cached);
        }
        condition = cached;
      }
    }
    for (const strategy of requirement.assessment.strategies) {
      plan.push({ requirementId: requirement.id, strategyId: strategy.id, scope: { ...SCOPE }, applicability: condition.applicability });
      assessments.push(await assess(requirement, strategy, condition, registered));
    }
  }

  const limitations: Limitation[] = [];
  const note = (code: string, message: string): void => { if (!limitations.some(l => l.code === code)) limitations.push({ code, message }); };
  for (const a of assessments) {
    const code = a.limitations?.[0]?.code;
    if (a.status === 'NOT_EVALUATED' && code) note(code, {
      SEMANTIC_REVIEW_REQUIRED: 'Semantic requirements remain unresolved until an agent or human reviews them.',
      CHECK_UNAVAILABLE: 'Some strategies have no registered check in this engine.',
      CONDITION_UNAVAILABLE: 'Some applicability conditions are not registered in this engine.',
      APPLICABILITY_UNKNOWN: 'Applicability could not be established for some requirements.'
    }[code] ?? 'Some evaluations were not performed.');
    if (a.status === 'ERROR') note('CHECK_ERROR', 'Some checks failed to complete; their requirements are unresolved.');
    if (a.status === 'REVIEW_REQUIRED') note('CANDIDATE_REVIEW_REQUIRED', 'Heuristic candidates and inconclusive results require review.');
    if (a.coverage.excluded) note('EXCLUSIONS', 'Some units were excluded from evaluation; see each assessment for reasons.');
  }
  if (!plan.length) note('NO_REQUIREMENTS_SELECTED', 'No requirements were selected for assessment.');

  const name = projectName(project);
  const report: DiagnosticReport = {
    schemaVersion: '1.0.0',
    id: 'report-' + randomUUID(),
    doctor: domain.id,
    execution: {
      status: assessments.some(a => a.status === 'ERROR') ? 'partial' : 'completed',
      mode: 'read-only', startedAt: startedAt.toISOString(), durationMs: Math.round(performance.now() - started)
    },
    versions: { engine: options.engineVersion, registry: domain.registryVersion, standards: { [domain.id]: domain.version } },
    project: { root: '.', ...(name ? { name } : {}) },
    discovery: {},
    requirements: selected.map(r => ({
      id: r.id, level: r.level, ...(r.severity ? { severity: r.severity } : {}),
      strategies: r.assessment.strategies.map(({ id, type, purpose }) => ({ id, type, purpose })) as DiagnosticReport['requirements'][number]['strategies']
    })),
    assessmentPlan: plan,
    assessments,
    summary: { compliance: 'undetermined', requirements: { total: 0, passed: 0, failed: 0, notApplicable: 0, unresolved: 0 }, findings: { violations: 0, candidates: 0, observations: 0 } },
    coverage: { scopeDiscovery: 'complete', deterministic: 'not_applicable', heuristic: 'not_applicable', semantic: 'not_applicable' },
    limitations
  };
  Object.assign(report, aggregateReport(report));
  const validation = validateReport(report, { requirements: domain.requirements });
  if (!validation.valid) throw new Error('NES produced an invalid report: ' + validation.diagnostics.map(d => d.code + ' ' + d.path).join('; '));
  return report;
}

function projectName(project: ProjectSnapshot): string | undefined {
  try {
    const manifest = JSON.parse(project.read('package.json') ?? 'null') as { name?: unknown } | null;
    return typeof manifest?.name === 'string' && /\S/.test(manifest.name) ? manifest.name : undefined;
  } catch {
    return undefined;
  }
}
