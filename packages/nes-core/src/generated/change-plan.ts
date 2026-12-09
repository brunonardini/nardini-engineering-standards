/* Generated from schemas/v1. Do not edit. */

/**
 * An action for the user. Instructions are informational and never executed.
 */
export type Instruction = {
  type: "command" | "manual";
  description: string;
  command?: string;
};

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
export interface Limitation {
  code: string;
  message: string;
  /**
   * Requirement the limitation applies to, when it concerns a single requirement.
   */
  requirementId?: string;
}
