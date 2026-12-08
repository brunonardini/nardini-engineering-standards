/* Generated from schemas/v1. Do not edit. */

export type Strategy = {
  id: string;
  type: "deterministic" | "heuristic" | "semantic";
  purpose: "verification" | "candidate-discovery";
  check?: string;
  /**
   * Minimum items: 1
   */
  guidance?: [string, ...string[]];
} & {
  id: string;
  type: "deterministic" | "heuristic" | "semantic";
  purpose: "verification" | "candidate-discovery";
  check?: string;
  /**
   * Minimum items: 1
   */
  guidance?: [string, ...string[]];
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

export interface EngineeringRequirement {
  schemaVersion: "1.0.0";
  id: string;
  title: string;
  description: string;
  level: "MUST" | "SHOULD" | "MAY";
  category: string;
  assessment: {
    /**
     * Minimum items: 1
     */
    strategies: [Strategy, ...Strategy[]];
  };
  applicability?: {
    condition: string;
    parameters?: {
      [k: string]: JsonValue;
    };
  };
  severity?: "critical" | "high" | "medium" | "low" | "info";
  recommendation?: Recommendation;
  references?: (
    | {
        type: "standard";
        target: string;
      }
    | {
        type: "external";
        target: string;
      }
  )[];
  tags?: string[];
  lifecycle?: {
    status: "active" | "deprecated";
    deprecatedSince?: string;
    replacedBy?: string[];
  };
}
export interface Recommendation {
  summary: string;
  guidance?: string;
}
