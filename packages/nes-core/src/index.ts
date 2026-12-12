import metadata from '../package.json' with { type: 'json' };
/** The engine version; Registry versions are resolved independently. */
export const engineVersion: string = metadata.version;

export type { EngineeringRequirement, Strategy } from './generated/engineering-requirement.js';
export type { EngineeringCatalog } from './generated/engineering-catalog.js';
export type { AssessmentResult, Finding, Evidence, Scope, Coverage, Evaluator, Location, Limitation, Recommendation, JsonValue } from './generated/assessment-result.js';
export type { DiagnosticReport } from './generated/diagnostic-report.js';
export type { ChangePlan, Change, Instruction, Reason } from './generated/change-plan.js';
export type { AdoptionPlan } from './generated/adoption-plan.js';
export { preparePlan, createPlan, validateAdoptionPlan } from './engine/plan.js';
export type { PlanChoice, PlanOptions, PlanningContext } from './engine/plan.js';
export { validateStructure, parseContractYaml, parseContractJson, MAX_YAML_BYTES, DEFAULT_MAX_JSON_BYTES } from './contracts/structural.js';
export type { Diagnostic, Validation, JsonParseOptions } from './contracts/structural.js';
export { aggregateReport } from './contracts/aggregation.js';
export { validateRequirement, validateAssessment, validateReport, validateCatalogs, selectRequirements } from './contracts/validation.js';
export type { ReportContext, CatalogDomain, CatalogValidation } from './contracts/validation.js';
export type { RequirementLevel, Severity, AssessmentType, AssessmentStatus, CoverageStatus, FindingKind, ExecutionStatus, ComplianceStatus } from './contracts/types.js';
export { validateChangePlan, diffChangePlan, MAX_CHANGE_BYTES, MAX_PLAN_CONTENT_BYTES } from './contracts/change-plan.js';
export type { ChangePlanContext, ChangeDiff } from './contracts/change-plan.js';
export { scanProject } from './engine/project.js';
export type { ProjectSnapshot } from './engine/project.js';
export { loadRegistry, resolveDomain, listDomains, findRequirements } from './engine/registry.js';
export type { LoadedRegistry, DomainDefinition } from './engine/registry.js';
export { runDoctor } from './engine/doctor.js';
export type { Applicability, Check, CheckContext, CheckFinding, CheckOutcome, Condition, ConditionResult, DoctorOptions, GatePack } from './engine/doctor.js';
export { UsageError, RegistryError } from './engine/errors.js';

export { applyPlan, readAdoptionPlan, createInstallPlan } from './engine/apply.js';
export type { ApplyOptions, ApplyPreview } from './engine/apply.js';

export { inspectPlanDocument, writePlanDocument } from './engine/plan-document.js';
export type { PlanDocumentOptions } from './engine/plan-document.js';
