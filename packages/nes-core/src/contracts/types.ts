import type { EngineeringRequirement } from '../generated/engineering-requirement.js';
import type { AssessmentResult } from '../generated/assessment-result.js';
import type { DiagnosticReport } from '../generated/diagnostic-report.js';

// Public vocabulary aliases are derived from generated structures, never duplicated enums.
export type RequirementLevel = EngineeringRequirement['level'];
export type Severity = NonNullable<EngineeringRequirement['severity']>;
export type AssessmentType = EngineeringRequirement['assessment']['strategies'][number]['type'];
export type AssessmentStatus = AssessmentResult['status'];
export type CoverageStatus = AssessmentResult['coverage']['status'];
export type FindingKind = AssessmentResult['findings'][number]['kind'];
export type ExecutionStatus = DiagnosticReport['execution']['status'];
export type ComplianceStatus = DiagnosticReport['summary']['compliance'];
