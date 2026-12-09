import metadata from '../package.json' with { type: 'json' };
/** The engine version; Registry versions are resolved independently. */
export const engineVersion: string = metadata.version;

export type { EngineeringRequirement, Strategy } from './generated/engineering-requirement.js';
export type { EngineeringCatalog } from './generated/engineering-catalog.js';
export type { AssessmentResult, Finding, Evidence, Scope, Coverage, Evaluator, Location, Limitation, Recommendation, JsonValue } from './generated/assessment-result.js';
export type { DiagnosticReport } from './generated/diagnostic-report.js';
export type { ChangePlan, Change, Instruction, Reason } from './generated/change-plan.js';
export { validateStructure, parseContractYaml, parseContractJson, MAX_YAML_BYTES, DEFAULT_MAX_JSON_BYTES } from './contracts/structural.js';
export type { Diagnostic, Validation, JsonParseOptions } from './contracts/structural.js';
export { aggregateReport } from './contracts/aggregation.js';
export { validateRequirement, validateAssessment, validateReport, validateCatalogs, selectRequirements } from './contracts/validation.js';
export type { ReportContext, CatalogDomain, CatalogValidation } from './contracts/validation.js';
export type { RequirementLevel, Severity, AssessmentType, AssessmentStatus, CoverageStatus, FindingKind, ExecutionStatus, ComplianceStatus } from './contracts/types.js';
export { validateChangePlan, diffChangePlan, MAX_CHANGE_BYTES, MAX_PLAN_CONTENT_BYTES } from './contracts/change-plan.js';
export type { ChangePlanContext, ChangeDiff } from './contracts/change-plan.js';
