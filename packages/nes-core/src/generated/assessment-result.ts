/* Generated from schemas/v1. Do not edit. */

export type Scope = {
  type: "repository" | "workspace" | "package" | "configuration" | "file" | "symbol";
  path: string;
  symbol?: string;
};
export type JsonValue =
  | null
  | boolean
  | number
  | string
  | JsonValue[]
  | {
      [k: string]: JsonValue;
    };

export interface AssessmentResult {
  schemaVersion: "1.0.0";
  id: string;
  requirementId: string;
  strategyId: string;
  status: "PASS" | "FAIL" | "NOT_APPLICABLE" | "NOT_EVALUATED" | "REVIEW_REQUIRED" | "ERROR";
  scope: Scope;
  evaluator: Evaluator;
  findings: Finding[];
  evidence: Evidence[];
  coverage: Coverage;
  limitations?: Limitation[];
  durationMs?: number;
}
export interface Evaluator {
  type: "quality-gate" | "heuristic" | "agent" | "human" | "engine";
  id: string;
  version?: string;
  provider?: string;
  model?: string;
}
export interface Finding {
  id: string;
  kind: "violation" | "candidate" | "observation";
  severity: "critical" | "high" | "medium" | "low" | "info";
  message: string;
  location?: Location;
  expected?: JsonValue;
  actual?: JsonValue;
  evidence: Evidence[];
  recommendation?: Recommendation;
  remediation?: {
    type: "automatic" | "assisted" | "manual";
    fixId?: string;
  };
  defaultSeverity?: "critical" | "high" | "medium" | "low" | "info";
  severityRationale?: string;
  candidateId?: string;
}
export interface Location {
  file: string;
  line?: number;
  column?: number;
  symbol?: string;
  pointer?: string;
}
export interface Evidence {
  type: "configuration" | "dependency" | "source" | "diagnostic" | "execution" | "semantic";
  description: string;
  location?: Location;
  observed?: JsonValue;
  code?: string;
}
export interface Recommendation {
  summary: string;
  guidance?: string;
}
export interface Coverage {
  status: "complete" | "partial" | "unknown" | "none";
  unit?: string;
  discovered?: number;
  evaluated?: number;
  excluded?: number;
}
export interface Limitation {
  code: string;
  message: string;
  /**
   * Requirement the limitation applies to, when it concerns a single requirement.
   */
  requirementId?: string;
}
