import { readFile, writeFile, mkdir, readdir, rm } from 'node:fs/promises';
import { resolve, sep } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { compile } from 'json-schema-to-typescript';

const root = new URL('../../../', import.meta.url);
const schemaDir = new URL('schemas/v1/', root);
const names = (await readdir(schemaDir)).filter(name => name.endsWith('.schema.json')).sort();
const schemas = Object.fromEntries(await Promise.all(names.map(async name => [name, JSON.parse(await readFile(new URL(name, schemaDir), 'utf8'))])));
const outputIndex = process.argv.indexOf('--output-dir');
if (outputIndex >= 0 && !process.argv[outputIndex + 1]) throw new Error('--output-dir requires a directory.');
const target = outputIndex >= 0
  ? pathToFileURL(resolve(process.argv[outputIndex + 1]) + sep)
  : new URL('../src/generated/', import.meta.url);
if (!process.argv.includes('--check')) await mkdir(target, { recursive: true });
if (process.argv.includes('--copy')) {
  const output = new URL('../dist/schemas/', import.meta.url);
  await mkdir(output, { recursive: true });
  for (const name of names) await writeFile(new URL(name, output), JSON.stringify(schemas[name], null, 2) + '\n');
} else {
  const expected = names.filter(name => name !== 'common.schema.json').map(name => name.replace('.schema.json', '.ts'));
  for (const name of await readdir(target).catch(() => [])) {
    if (!name.endsWith('.ts') || expected.includes(name)) continue;
    if (process.argv.includes('--check')) throw new Error('Obsolete generated contract: ' + name);
    await rm(new URL(name, target));
  }
  // Resolve only this allowlisted local schema family; never fetch schema IDs.
  const resolver = {
    order: 1,
    canRead: file => Object.values(schemas).some(schema => schema.$id === file.url),
    read: file => JSON.stringify(Object.values(schemas).find(schema => schema.$id === file.url))
  };
  for (const name of names.filter(name => name !== 'common.schema.json')) {
    const generated = await compile(schemas[name], schemas[name].title, {
      cwd: fileURLToPath(schemaDir), bannerComment: '/* Generated from schemas/v1. Do not edit. */',
      $refOptions: { resolve: { file: false, http: false, local: resolver } },
      enableConstEnums: false, unknownAny: true, additionalProperties: false, format: true
    });
    const source = generated.replace(/@minItems/g, 'Minimum items:');
    const path = new URL(name.replace('.schema.json', '.ts'), target);
    if (process.argv.includes('--check')) {
      if (await readFile(path, 'utf8').catch(() => '') !== source) throw new Error('Stale generated contract: ' + name);
    } else await writeFile(path, source);
  }
}
