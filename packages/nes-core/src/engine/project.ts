import { readFileSync } from 'node:fs';
import { readdir } from 'node:fs/promises';
import { join } from 'node:path';
import ignore from 'ignore';
import type { Ignore } from 'ignore';

/**
 * Read-only view of an assessed project.
 *
 * @remarks
 * Paths are repository-relative POSIX paths. Files ignored by the project's
 * `.gitignore` files, dependency directories and Git metadata are not listed,
 * and symbolic links are never followed, so checks see the project's own files
 * and cannot read outside its root. Git itself is never executed: repository
 * configuration could otherwise run commands. Nothing is ever written.
 */
export interface ProjectSnapshot {
  /** Absolute project root. */
  readonly root: string;
  /** Sorted regular files of the project. */
  readonly files: readonly string[];
  has(path: string): boolean;
  /** UTF-8 content of a listed file; `undefined` for paths outside the snapshot. */
  read(path: string): string | undefined;
}

/** Directories that never contain project sources and are not traversed. */
const SKIPPED_DIRECTORIES = new Set(['node_modules', '.git']);

export async function scanProject(root: string): Promise<ProjectSnapshot> {
  const files: string[] = [];
  /** `.gitignore` rules of each ancestor directory, applied relative to that directory. */
  type Rules = { base: string; matcher: Ignore }[];
  const ignored = (rules: Rules, path: string, directory: boolean): boolean =>
    rules.some(({ base, matcher }) => matcher.ignores((base ? path.slice(base.length + 1) : path) + (directory ? '/' : '')));
  async function walk(relative: string, inherited: Rules): Promise<void> {
    const entries = await readdir(relative ? join(root, relative) : root, { withFileTypes: true });
    let rules = inherited;
    if (entries.some(entry => entry.name === '.gitignore' && entry.isFile())) {
      rules = [...inherited, { base: relative, matcher: ignore().add(readFileSync(join(root, relative, '.gitignore'), 'utf8')) }];
    }
    for (const entry of entries) {
      const path = relative ? relative + '/' + entry.name : entry.name;
      if (entry.isDirectory()) {
        if (!SKIPPED_DIRECTORIES.has(entry.name) && !ignored(rules, path, true)) await walk(path, rules);
      } else if (entry.isFile() && !ignored(rules, path, false)) files.push(path);
      // Symbolic links, sockets and devices are deliberately ignored.
    }
  }
  await walk('', []);
  files.sort();
  const listed = new Set(files);
  const cache = new Map<string, string>();
  return {
    root,
    files,
    has: path => listed.has(path),
    read(path) {
      if (!listed.has(path)) return undefined;
      let content = cache.get(path);
      if (content === undefined) {
        content = readFileSync(join(root, path), 'utf8');
        cache.set(path, content);
      }
      return content;
    }
  };
}
