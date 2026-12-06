import { spawnSync } from 'node:child_process';
import { readdir } from 'node:fs/promises';
if (process.env.NES_PUBLISH_ENABLED !== 'true' || process.env.GITHUB_ACTIONS !== 'true' || !process.env.ACTIONS_ID_TOKEN_REQUEST_URL) {
  throw new Error('Publication requires the explicitly enabled GitHub OIDC release job. See README.md.');
}
const pending = (await readdir(new URL('../.changeset/', import.meta.url))).some(name => name.endsWith('.md') && name !== 'README.md');
if (pending) throw new Error('Merge the version PR before publishing; pending changesets remain.');
const result = spawnSync('pnpm', ['exec', 'changeset', 'publish'], { stdio: 'inherit', env: { ...process.env, NPM_CONFIG_PROVENANCE: 'true' } });
if (result.error) throw result.error;
process.exitCode = result.status ?? 1;
