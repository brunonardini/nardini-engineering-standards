/* Generated from schemas/v1. Do not edit. */

export type Scope = {
  type: "repository" | "workspace" | "package" | "configuration" | "file" | "symbol";
  path: string;
  symbol?: string;
};
export type SnapshotStrategy = {
  id: string;
  type: "deterministic" | "heuristic" | "semantic";
  purpose: "verification" | "candidate-discovery";
} & {
  id: string;
  type: "deterministic" | "heuristic" | "semantic";
  purpose: "verification" | "candidate-discovery";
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
/**
 * An action for the user. Instructions are informational and never executed.
 */
export type Instruction = {
  type: "command" | "manual";
  description: string;
  command?: string;
};

export interface AdoptionPlan {
  schemaVersion: "1.0.0";
  id: string;
  domain: string;
  report: DiagnosticReport;
  selections: string[];
  project: ChangePlan;
  artifacts: {
    id: string;
    type: "skill" | "rule";
    host: "codex" | "claude-code";
    scope: "user" | "project";
    plan: ChangePlan;
  }[];
}
export interface DiagnosticReport {
  schemaVersion: "1.0.0";
  id: string;
  doctor: string;
  execution: {
    status: "completed" | "partial" | "failed";
    mode: "read-only" | "trusted";
    startedAt: string;
    durationMs?: number;
  };
  versions: {
    engine: string;
    registry: string | null;
    standards: {
      [k: string]: string;
    };
  };
  project: {
    root: string;
    name?: string;
    revision?: string;
  };
  discovery: {
    technologies?: {
      id: string;
      declaredVersion?: string;
      resolvedVersion?: string;
      scope?: Scope;
    }[];
    configurations?: {
      type: string;
      path: string;
    }[];
    packageManager?: {
      name: string;
      version?: string;
    };
    workspace?: {
      detected: boolean;
      packages?: string[];
    };
  };
  requirements: {
    id: string;
    level: "MUST" | "SHOULD" | "MAY";
    /**
     * Minimum items: 1
     */
    strategies: [SnapshotStrategy, ...SnapshotStrategy[]];
    severity?: "critical" | "high" | "medium" | "low" | "info";
  }[];
  assessmentPlan: {
    requirementId: string;
    strategyId: string;
    scope: Scope;
    applicability: "applicable" | "not_applicable" | "unknown";
  }[];
  assessments: AssessmentResult[];
  summary: {
    compliance: "compliant" | "non_compliant" | "undetermined" | "not_applicable";
    requirements: {
      total: number;
      passed: number;
      failed: number;
      notApplicable: number;
      unresolved: number;
    };
    findings: {
      violations: number;
      candidates: number;
      observations: number;
    };
  };
  coverage: {
    scopeDiscovery: "complete" | "partial" | "unknown" | "none";
    deterministic: "complete" | "partial" | "unknown" | "none" | "not_applicable";
    heuristic: "complete" | "partial" | "unknown" | "none" | "not_applicable";
    semantic: "complete" | "partial" | "unknown" | "none" | "not_applicable";
  };
  limitations: Limitation[];
  recommendations?: Recommendation[];
  derivedFrom?: string;
  candidateResolutions?: {
    candidateId: string;
    assessmentId: string;
    status: "confirmed" | "dismissed" | "unresolved";
    findingId?: string;
    rationale?: string;
  }[];
}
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
export interface ChangePlan {
  schemaVersion: "1.0.0";
  id: string;
  kind: "install" | "fix";
  domain: string;
  versions: {
    engine: string;
    registry: string;
    standards: {
      [k: string]: string;
    };
  };
  source?: {
    reportId: string;
  };
  changes: Change[];
  instructions: Instruction[];
  limitations?: Limitation[];
}
export interface Change {
  /**
   * Repository-relative file path; never the repository root.
   */
  path: string;
  operation: "create" | "modify" | "delete";
  /**
   * Hash of the file before the change; null when the file must not exist.
   */
  before: Sha256 | null;
  /**
   * Complete final UTF-8 content of the file.
   */
  content?: string;
  after?: Sha256;
  /**
   * Minimum items: 1
   */
  reasons: [Reason, ...Reason[]];
}
export interface Sha256 {
  sha256: string;
}
export interface Reason {
  requirementId: string;
  fixId?: string;
  findingId?: string;
}
