import { execFileSync } from 'node:child_process';
import { readFile } from 'node:fs/promises';
const base = process.argv[2];
if (!base) throw new Error('Pass a fetched base revision to compare against.');
const changed = execFileSync('git', ['diff', '--no-renames', '--name-only', base + '...HEAD'], { encoding: 'utf8' }).trim().split('\n');
if (changed.some(path => /^(standards|rules|skills|quality-gates)\//.test(path))) {
  const candidates = changed.filter(path => /^\.changeset\/[^/]+\.md$/.test(path) && !path.endsWith('/README.md'));
  const contents = await Promise.all(candidates.map(path => readFile(path, 'utf8').catch(() => '')));
  const hasRegistryRelease = contents.some(text => {
    const header = text.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/)?.[1] ?? '';
    return /^["']?@nardini\/nes-registry["']?:\s*(patch|minor|major)\s*$/m.test(header);
  });
  if (!hasRegistryRelease) {
    throw new Error('Canonical artifact changes require a Registry changeset. Run pnpm changeset.');
  }
}
console.log('Canonical artifact release intent verified.');
