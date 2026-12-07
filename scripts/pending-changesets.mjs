import { appendFile, readdir } from 'node:fs/promises';
const entries = await readdir(new URL('../.changeset/', import.meta.url));
const pending = entries.some(name => name.endsWith('.md') && name !== 'README.md');
if (process.env.GITHUB_OUTPUT) await appendFile(process.env.GITHUB_OUTPUT, 'pending=' + pending + '\n');
console.log('Pending changesets: ' + pending);
