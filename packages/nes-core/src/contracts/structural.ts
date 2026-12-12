import { readFileSync } from 'node:fs';
import { Ajv2020 } from 'ajv/dist/2020.js';
import type { ValidateFunction } from 'ajv/dist/2020.js';
import { fullFormats } from 'ajv-formats/dist/formats.js';
import { parseDocument } from 'yaml';
import type { EngineeringRequirement } from '../generated/engineering-requirement.js';
import type { EngineeringCatalog } from '../generated/engineering-catalog.js';
import type { AssessmentResult } from '../generated/assessment-result.js';
import type { DiagnosticReport } from '../generated/diagnostic-report.js';
import type { ChangePlan } from '../generated/change-plan.js';
import type { AdoptionPlan } from '../generated/adoption-plan.js';

export interface Diagnostic {
  path: string;
  code: string;
  message: string;
}
export interface Validation<T> {
  valid: boolean;
  value?: T;
  diagnostics: Diagnostic[];
  /** Warnings expose context that was not verified, without asserting invalidity. */
  warnings: Diagnostic[];
}
export interface Contracts {
  'adoption-plan': AdoptionPlan;
  'engineering-requirement': EngineeringRequirement;
  'engineering-catalog': EngineeringCatalog;
  'assessment-result': AssessmentResult;
  'diagnostic-report': DiagnosticReport;
  'change-plan': ChangePlan;
}

/** Requirement and catalog documents are small authored files. */
export const MAX_YAML_BYTES = 1_048_576;
/** Reports grow with project size; callers may raise this bound explicitly. */
export const DEFAULT_MAX_JSON_BYTES = 64 * 1_048_576;
const SUPPORTED_VERSION = '1.0.0';
const names = ['common', 'engineering-requirement', 'engineering-catalog', 'assessment-result', 'diagnostic-report', 'change-plan', 'adoption-plan'];
let ajv: Ajv2020 | undefined;

/**
 * Compile bundled schemas on first use, so importing the engine (for example to
 * report its version) performs no file access.
 */
function validatorFor(kind: keyof Contracts): ValidateFunction {
  if (!ajv) {
    const instance = new Ajv2020({ allErrors: true, strict: true, strictRequired: false, formats: fullFormats });
    for (const name of names) {
      // Source and packed builds both resolve bundled schemas; IDs are never fetched.
      const source = import.meta.url.endsWith('.ts')
        ? new URL('../../../../schemas/v1/' + name + '.schema.json', import.meta.url)
        : new URL('../schemas/' + name + '.schema.json', import.meta.url);
      instance.addSchema(JSON.parse(readFileSync(source, 'utf8')));
    }
    ajv = instance;
  }
  const validator = ajv.getSchema('https://nes.nardini.dev/schemas/' + SUPPORTED_VERSION + '/' + kind + '.schema.json');
  if (!validator) throw new Error('Missing bundled schema: ' + kind);
  return validator;
}

function jsonCompatible(value: unknown, depth = 0, ancestors = new Set<unknown>()): boolean {
  if (depth > 64) return false;
  if (value === null || typeof value === 'string' || typeof value === 'boolean') return true;
  if (typeof value === 'number') return Number.isFinite(value);
  if (typeof value !== 'object' || ancestors.has(value)) return false;
  if (!Array.isArray(value) && Object.getPrototypeOf(value) !== Object.prototype && Object.getPrototypeOf(value) !== null) return false;
  ancestors.add(value);
  const entries = Object.entries(value);
  const valid = entries.every(([key, item]) => !['__proto__', 'constructor', 'prototype'].includes(key) && jsonCompatible(item, depth + 1, ancestors));
  ancestors.delete(value);
  return valid;
}

/** Validate only structure. No defaults, coercion, mutation or remote resolution. */
export function validateStructure<K extends keyof Contracts>(kind: K, input: unknown): Validation<Contracts[K]> {
  const diagnostics: Diagnostic[] = [];
  if (!jsonCompatible(input)) diagnostics.push({ path: '', code: 'INVALID_JSON', message: 'Expected bounded JSON-compatible data without unsafe keys.' });
  else {
    // An unsupported version is reported once; schema errors for the same field would only repeat it.
    const unsupported = input !== null && typeof input === 'object' && 'schemaVersion' in input && input.schemaVersion !== SUPPORTED_VERSION;
    if (unsupported) diagnostics.push({ path: '/schemaVersion', code: 'UNSUPPORTED_VERSION', message: 'Only schemaVersion ' + SUPPORTED_VERSION + ' is supported.' });
    const validator = validatorFor(kind);
    if (!validator(input)) for (const error of validator.errors ?? []) {
      if (unsupported && error.instancePath === '/schemaVersion') continue;
      diagnostics.push({ path: error.instancePath, code: 'SCHEMA_' + error.keyword.toUpperCase(), message: error.message ?? 'Invalid structure' });
    }
  }
  return diagnostics.length ? { valid: false, diagnostics, warnings: [] } : { valid: true, value: input as Contracts[K], diagnostics, warnings: [] };
}

/** Parse a single bounded YAML document as data; reject duplicate keys and tags. */
export function parseContractYaml(text: string): Validation<unknown> {
  try {
    if (Buffer.byteLength(text) > MAX_YAML_BYTES) throw new Error('YAML exceeds 1 MiB input limit.');
    const doc = parseDocument(text, { uniqueKeys: true, schema: 'core', customTags: [], strict: true });
    if (doc.errors.length || doc.warnings.length) throw new Error([...doc.errors, ...doc.warnings].map(e => e.message).join('; '));
    const value: unknown = doc.toJS({ maxAliasCount: 20 });
    if (!jsonCompatible(value)) throw new Error('YAML must contain bounded JSON-compatible data without unsafe keys.');
    return { valid: true, value, diagnostics: [], warnings: [] };
  } catch (error) {
    return { valid: false, diagnostics: [{ path: '', code: 'UNSAFE_YAML', message: error instanceof Error ? error.message : String(error) }], warnings: [] };
  }
}

export interface JsonParseOptions {
  /** Maximum UTF-8 input size; defaults to {@link DEFAULT_MAX_JSON_BYTES}. */
  maxBytes?: number;
}

/**
 * Parse bounded JSON text (typically a report) before structural validation.
 *
 * @remarks
 * The byte bound keeps exhaustive schema diagnostics affordable for untrusted
 * input. The parsed value must still pass {@link validateStructure}.
 */
export function parseContractJson(text: string, options: JsonParseOptions = {}): Validation<unknown> {
  const maxBytes = options.maxBytes ?? DEFAULT_MAX_JSON_BYTES;
  if (Buffer.byteLength(text) > maxBytes) {
    return { valid: false, diagnostics: [{ path: '', code: 'INPUT_TOO_LARGE', message: 'JSON exceeds the ' + maxBytes + '-byte input limit.' }], warnings: [] };
  }
  try {
    const value: unknown = JSON.parse(text);
    if (!jsonCompatible(value)) throw new Error('JSON must contain bounded data without unsafe keys.');
    return { valid: true, value, diagnostics: [], warnings: [] };
  } catch (error) {
    return { valid: false, diagnostics: [{ path: '', code: 'INVALID_JSON', message: error instanceof Error ? error.message : String(error) }], warnings: [] };
  }
}
