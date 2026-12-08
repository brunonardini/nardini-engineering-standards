import { createHash } from 'node:crypto';
import { lstat, mkdir, readdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
export const pillars = ['standards', 'rules', 'skills', 'quality-gates'];
const packageRoot = fileURLToPath(new URL('../', import.meta.url));
const repositoryRoot = resolve(packageRoot, '../..');
export async function collect(root) {
  const files = new Map();
  async function walk(relative) {
    const entries = await readdir(join(root, relative), { withFileTypes: true });
    entries.sort((a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0);
    for (const entry of entries) {
      const path = relative ? relative + '/' + entry.name : entry.name;
      if (entry.isSymbolicLink()) throw new Error('Symlinks are not permitted: ' + path);
      if (entry.isDirectory()) await walk(path);
      else if (entry.isFile()) files.set(path, await readFile(join(root, path)));
      else throw new Error('Unsupported artifact: ' + path);
    }
  }
  for (const pillar of pillars) {
    if (!(await lstat(join(root, pillar))).isDirectory()) throw new Error('Pillars must be real directories: ' + pillar);
    await walk(pillar);
  }
  return files;
}
export async function expectedDistribution(root, version) {
  const artifacts = await collect(root);
  const manifest = { version, artifacts: [...artifacts].map(([path, bytes]) => ({ path, sha256: createHash('sha256').update(bytes).digest('hex') })) };
  const output = new Map([...artifacts].map(([path, bytes]) => ['artifacts/' + path, bytes]));
  output.set('manifest.json', Buffer.from(JSON.stringify(manifest, null, 2) + '\n'));
  output.set('LICENSE', await readFile(join(root, 'LICENSE')));
  return output;
}
export async function buildRegistry(root, destination, version) {
  const expected = await expectedDistribution(root, version);
  await rm(destination, { recursive: true, force: true });
  for (const [path, bytes] of expected) {
    await mkdir(dirname(join(destination, path)), { recursive: true });
    await writeFile(join(destination, path), bytes);
  }
}
export async function validateRegistry(root, destination, version) {
  const expected = await expectedDistribution(root, version);
  const actualPaths = [];
  async function walk(relative) {
    for (const entry of await readdir(join(destination, relative), { withFileTypes: true })) {
      const path = relative ? relative + '/' + entry.name : entry.name;
      if (entry.isDirectory()) await walk(path);
      else if (entry.isFile()) actualPaths.push(path);
      else throw new Error('Unsupported distribution entry: ' + path);
    }
  }
  await walk('');
  const actual = new Set(actualPaths);
  const missing = [...expected.keys()].filter(path => !actual.has(path));
  const unexpected = actualPaths.filter(path => !expected.has(path)).sort();
  if (missing.length) throw new Error('Missing Registry files: ' + missing.join(', '));
  if (unexpected.length) throw new Error('Unexpected Registry files: ' + unexpected.join(', '));
  for (const [path, bytes] of expected) {
    if (!(await readFile(join(destination, path))).equals(bytes)) throw new Error('Registry drift: ' + path);
  }
}
if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const { version } = JSON.parse(await readFile(join(packageRoot, 'package.json'), 'utf8'));
  const destination = join(packageRoot, 'dist');
  if (process.argv[2] === 'build') await buildRegistry(repositoryRoot, destination, version);
  else if (process.argv[2] === 'validate') await validateRegistry(repositoryRoot, destination, version);
  else throw new Error('Expected build or validate');
}
