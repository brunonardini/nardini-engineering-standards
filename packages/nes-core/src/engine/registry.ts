import { createHash } from 'node:crypto';
import { lstat, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import type { EngineeringRequirement } from '../generated/engineering-requirement.js';
import type { EngineeringCatalog } from '../generated/engineering-catalog.js';
import { parseContractJson, parseContractYaml, validateStructure } from '../contracts/structural.js';
import { validateCatalogs } from '../contracts/validation.js';
import { RegistryError, UsageError } from './errors.js';

/**
 * Registry content loaded from a directory and verified against its manifest.
 *
 * @remarks
 * The directory holds `manifest.json` and `artifacts/`, as produced by the
 * Registry package build. Every listed artifact is hash-verified before use;
 * unlisted files are ignored. Registry content is data and is never executed.
 */
export interface LoadedRegistry {
  readonly version: string;
  /** Artifact text keyed by manifest path (for example `standards/typescript/catalog.yaml`). */
  readonly artifacts: ReadonlyMap<string, string>;
}

export interface DomainDefinition {
  readonly id: string;
  readonly aliases: readonly string[];
  readonly title: string;
  /** Domain standard version from its catalog. */
  readonly version: string;
  readonly registryVersion: string;
  /** Every catalog requirement, including deprecated ones. */
  readonly requirements: readonly EngineeringRequirement[];
}

const SAFE_PATH = /^(?![\\/])(?!.*(?:^|\/)\.{1,2}(?:\/|$))[^\\\0]+$/;
const VERSION = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:[-+][0-9A-Za-z.-]+)?$/;

/**
 * Load a Registry directory and verify every manifest artifact's SHA-256.
 *
 * @throws RegistryError when the manifest is missing or malformed, an artifact
 * is missing or not a regular file, or an artifact's bytes do not match its hash.
 */
export async function loadRegistry(directory: string): Promise<LoadedRegistry> {
  const manifestText = await readFile(join(directory, 'manifest.json'), 'utf8').catch(() => {
    throw new RegistryError('No Registry manifest at ' + join(directory, 'manifest.json'));
  });
  const parsed = parseContractJson(manifestText);
  const manifest = parsed.value as { version?: unknown; artifacts?: unknown } | undefined;
  if (!manifest || typeof manifest.version !== 'string' || !VERSION.test(manifest.version) || !Array.isArray(manifest.artifacts)) {
    throw new RegistryError('Malformed Registry manifest.');
  }
  const artifacts = new Map<string, string>();
  for (const entry of manifest.artifacts as unknown[]) {
    const { path, sha256 } = (entry ?? {}) as { path?: unknown; sha256?: unknown };
    if (typeof path !== 'string' || !SAFE_PATH.test(path) || typeof sha256 !== 'string') throw new RegistryError('Malformed Registry manifest entry.');
    const file = join(directory, 'artifacts', path);
    const stats = await lstat(file).catch(() => undefined);
    if (!stats?.isFile()) throw new RegistryError('Missing Registry artifact: ' + path);
    const bytes = await readFile(file);
    if (createHash('sha256').update(bytes).digest('hex') !== sha256) throw new RegistryError('Registry integrity mismatch: ' + path);
    artifacts.set(path, bytes.toString('utf8'));
  }
  return { version: manifest.version, artifacts };
}

interface CatalogEntry { directory: string; catalog: EngineeringCatalog; text: string }

function catalogs(registry: LoadedRegistry): CatalogEntry[] {
  const entries: CatalogEntry[] = [];
  for (const [path, text] of registry.artifacts) {
    const match = /^standards\/([^/]+)\/catalog\.yaml$/.exec(path);
    if (!match) continue;
    const parsed = parseContractYaml(text);
    const catalog = parsed.value === undefined ? undefined : validateStructure('engineering-catalog', parsed.value).value;
    if (!catalog) throw new RegistryError('Invalid catalog: ' + path);
    entries.push({ directory: match[1]!, catalog, text });
  }
  return entries.sort((a, b) => a.catalog.id.localeCompare(b.catalog.id));
}

/** Canonical domain IDs available in the Registry. */
export function listDomains(registry: LoadedRegistry): string[] {
  return catalogs(registry).map(entry => entry.catalog.id);
}

/**
 * Resolve a domain by canonical ID or alias and validate its catalog and requirements.
 *
 * @throws UsageError when no domain has the given ID or alias.
 * @throws RegistryError when the domain's catalog or requirements are invalid.
 */
export function resolveDomain(registry: LoadedRegistry, name: string): DomainDefinition {
  const all = catalogs(registry);
  const entry = all.find(e => e.catalog.id === name || e.catalog.aliases?.includes(name));
  if (!entry) throw new UsageError('Unknown domain: ' + name + '. Available: ' + (all.map(e => e.catalog.id).join(', ') || 'none') + '.');
  const documents: Record<string, string> = {};
  for (const file of entry.catalog.requirements) {
    const text = registry.artifacts.get('standards/' + entry.directory + '/' + file);
    if (text !== undefined) documents[file] = text;
  }
  const standardPaths = [...registry.artifacts.keys()].filter(path => path.startsWith('standards/')).map(path => path.slice('standards/'.length));
  const validation = validateCatalogs([{ catalog: entry.text, documents }], standardPaths);
  if (!validation.valid) {
    throw new RegistryError('Invalid domain ' + entry.catalog.id + ': ' + validation.diagnostics.map(d => d.code + ' ' + d.path).join('; '));
  }
  return {
    id: entry.catalog.id,
    aliases: entry.catalog.aliases ?? [],
    title: entry.catalog.title,
    version: entry.catalog.version,
    registryVersion: registry.version,
    requirements: validation.requirements
  };
}

/**
 * Find requirements by ID across every domain of the Registry.
 *
 * @throws UsageError when an ID matches no requirement.
 */
export function findRequirements(registry: LoadedRegistry, ids: readonly string[]): EngineeringRequirement[] {
  const all = catalogs(registry).flatMap(entry => resolveDomain(registry, entry.catalog.id).requirements);
  return ids.map(id => {
    const requirement = all.find(r => r.id === id);
    if (!requirement) throw new UsageError('Unknown requirement: ' + id);
    return requirement;
  });
}
