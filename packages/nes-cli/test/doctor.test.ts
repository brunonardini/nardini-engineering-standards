import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { validateAdoptionPlan, validateReport } from '@nardini/nes-core';
import type { AdoptionPlan, DiagnosticReport } from '@nardini/nes-core';

const entry = fileURLToPath(new URL('../dist/index.js', import.meta.url));
const repository = fileURLToPath(new URL('../../../', import.meta.url));
const temporary: string[] = [];
let registry = '';

beforeAll(async () => {
  // Build a Registry from the canonical pillars exactly as the Registry package does.
  const script = new URL('../../nes-registry/scripts/registry.mjs', import.meta.url).href;
  const { buildRegistry } = await import(script) as { buildRegistry: (root: string, destination: string, version: string) => Promise<void> };
  registry = join(mkdtempSync(join(tmpdir(), 'nes-cli-registry-')), 'dist');
  temporary.push(dirname(registry));
  await buildRegistry(repository, registry, '0.0.0-test');
});
afterAll(() => { for (const path of temporary) rmSync(path, { recursive: true, force: true }); });

function project(files: Record<string, string>): string {
  const root = mkdtempSync(join(tmpdir(), 'nes-cli-project-'));
  temporary.push(root);
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), content);
  }
  return root;
}
const nes = (cwd: string, ...args: string[]) => {
  const result = spawnSync(process.execPath, [entry, ...args], { cwd, encoding: 'utf8' });
  for (const output of [result.stdout, result.stderr]) {
    if (output) { expect(output.startsWith('\n')).toBe(true); expect(output.endsWith('\n\n')).toBe(true); }
  }
  return result;
};
const json = (value: unknown): string => JSON.stringify(value, null, 2) + '\n';
const options = { strict: true, noUncheckedIndexedAccess: true, exactOptionalPropertyTypes: true, noImplicitOverride: true,
  noFallthroughCasesInSwitch: true, noImplicitReturns: true, verbatimModuleSyntax: true, module: 'NodeNext', moduleResolution: 'NodeNext' };
const conforming = (): Record<string, string> => ({
  'package.json': json({ name: 'fixture', scripts: { lint: 'eslint . --max-warnings 0' }, devDependencies: { 'typescript-eslint': '8.74.0' } }),
  'eslint.config.js': "import tseslint from 'typescript-eslint';\nexport default [...tseslint.configs.recommended, { rules: { 'tsdoc/syntax': 'error' } }];\n",
  'tsconfig.json': json({ compilerOptions: options }),
  'src/index.ts': '/** Display name; falls back to the e-mail address. */\nexport const label = (name?: string): string => name ?? "e-mail";\n'
});

describe('nes doctor and doctor --check', () => {
  it('diagnoses in text without changing the project', () => {
    const files = conforming();
    const root = project(files);
    const result = nes(root, 'doctor', 'ts', '--registry', registry);
    expect(result.status).toBe(0);
    expect(result.stdout).toContain('NES doctor: typescript 1.0.0');
    expect(result.stdout).toContain('Mandatory compliance: compliant');
    expect(result.stdout).toMatch(/PASS\s+TS-CMP-001/);
    expect(result.stdout + result.stderr).not.toContain('\u001b[');
    expect(readdirSync(root, { recursive: true }).map(String).sort()).toEqual(['eslint.config.js', 'package.json', 'src', 'src/index.ts', 'tsconfig.json']);
    for (const [path, content] of Object.entries(files)) expect(readFileSync(join(root, path), 'utf8')).toBe(content);
  });
  it('writes a valid JSON report only to --output', () => {
    const root = project(conforming());
    const output = join(dirname(registry), 'report.json');
    const result = nes(root, 'doctor', 'typescript', '--registry', registry, '--format', 'json', '--output', output, '--category', 'compiler');
    expect(result.status).toBe(0);
    expect(result.stdout).toBe('');
    const report = JSON.parse(readFileSync(output, 'utf8')) as DiagnosticReport;
    expect(report.requirements.map(r => r.id)).toEqual(['TS-CMP-001', 'TS-CMP-002', 'TS-CMP-003', 'TS-CMP-004']);
    expect(validateReport(report).valid).toBe(true);
    expect(readdirSync(root, { recursive: true }).map(String)).not.toContain('report.json');
  });
  it('maps compliance to enforcement exit codes', () => {
    expect(nes(project(conforming()), 'doctor', 'ts', '--check', '--registry', registry).status).toBe(0);
    const failing = nes(project({ ...conforming(), 'tsconfig.json': json({ compilerOptions: { ...options, strict: false } }) }), 'doctor', 'ts', '--check', '--registry', registry);
    expect(failing.status).toBe(2);
    expect(failing.stdout).toMatch(/FAIL\s+TS-CMP-001/);
    expect(nes(project({ ...conforming(), 'tsconfig.json': json({ extends: '@missing/base' }) }), 'doctor', 'ts', '--check', '--registry', registry).status).toBe(3);
    const warning = nes(project({ ...conforming(), 'tsconfig.json': json({ compilerOptions: { ...options, noImplicitReturns: false } }) }), 'doctor', 'ts', '--check', '--registry', registry);
    expect(warning.status).toBe(0);
    expect(warning.stdout).toMatch(/WARN\s+TS-CMP-004/);
  });
  it('reports usage and operational errors with distinct exit codes', () => {
    const root = project(conforming());
    const category = nes(root, 'doctor', 'ts', '--registry', registry, '--category', 'nope');
    expect(category.status).toBe(64);
    expect(category.stderr).toContain('Unknown category: nope');
    expect(nes(root, 'doctor', 'rust', '--registry', registry).status).toBe(64);
    expect(nes(root, 'doctor', 'ts', '--registry', registry, '--format', 'yaml').status).toBe(64);
    const missing = nes(root, 'doctor', 'ts', '--registry', join(root, 'missing'));
    expect(missing.status).toBe(1);
    expect(missing.stderr).toContain('No Registry manifest');
  });
});

describe('nes plan', () => {
  const planPath = (): string => join(mkdtempSync(join(tmpdir(), 'nes-plan-output-')), 'plan.json');
  function generate(files: Record<string, string>, ...args: string[]): { root: string; plan: AdoptionPlan; output: string } {
    const root = project(files);
    const output = planPath();
    temporary.push(dirname(output));
    const result = nes(root, 'plan', 'ts', '--registry', registry, '--output', output, ...args);
    expect(result.status, result.stderr).toBe(0);
    const plan = JSON.parse(readFileSync(output, 'utf8')) as AdoptionPlan;
    expect(validateAdoptionPlan(plan).valid).toBe(true);
    if (plan.project.changes.length || plan.artifacts.some(artifact => artifact.plan.changes.length)) {
      expect(result.stdout).toContain('Next step: review and apply the plan');
      expect(result.stdout).toContain('\nnes apply ');
    } else {
      expect(result.stdout).toContain('No changes to apply.');
      expect(result.stdout).not.toContain('\nnes apply ');
      expect(result.stdout).not.toContain('Next step:');
    }
    return { root, plan, output };
  }
  it('requires explicit selections without a terminal and lists choices without writing', () => {
    const root = project({});
    expect(nes(root, 'plan', 'ts', '--registry', registry).status).toBe(64);
    const listed = nes(root, 'plan', 'ts', '--registry', registry, '--list');
    expect(listed.status).toBe(0);
    expect(JSON.parse(listed.stdout)).toEqual(expect.arrayContaining([expect.objectContaining({ id: 'skill:codex' })]));
    expect(readdirSync(root)).toEqual([]);
  });
  it('plans adoption in a project without TypeScript without applying changes', () => {
    const { root, plan } = generate({}, '--all', '--scope', 'project');
    expect(plan.domain).toBe('typescript');
    expect(plan.report.summary.compliance).toBe('not_applicable');
    expect(plan.project.changes.map(c => c.path)).toEqual(expect.arrayContaining(['tsconfig.json', 'package.json', 'eslint.config.mjs']));
    expect(plan.artifacts).toHaveLength(4);
    expect(plan.artifacts.every(a => a.plan.changes.length > 0)).toBe(true);
    expect(plan.project.changes.every(c => c.before === null)).toBe(true);
    expect(readdirSync(root)).toEqual([]);
  });
  const actionableChoices = ['libraries', 'skill:codex', 'skill:claude-code', 'rule:codex', 'rule:claude-code'];
  it('omits satisfied requirements while retaining independently applicable changes', () => {
    const root = project(conforming());
    const listed = nes(root, 'plan', 'ts', '--registry', registry, '--list', '--scope', 'project');
    expect(listed.status, listed.stderr).toBe(0);
    const ids = (JSON.parse(listed.stdout) as { id: string }[]).map(choice => choice.id);
    for (const id of ['TS-MOD-002', 'TS-LNT-001', 'TS-LNT-003']) expect(ids).not.toContain(id);
    expect(ids).toEqual(actionableChoices);
  });
  it.each(actionableChoices)('plans independently applicable changes for %s', id => {
    const root = project(conforming());
    const output = planPath(); temporary.push(dirname(output));
    const result = nes(root, 'plan', 'ts', '--registry', registry, '--include', id, '--scope', 'project', '--output', output);
    expect(result.status, result.stderr).toBe(0);
    const plan = JSON.parse(readFileSync(output, 'utf8')) as AdoptionPlan;
    expect(plan.project.changes.length + plan.artifacts.flatMap(artifact => artifact.plan.changes).length).toBeGreaterThan(0);
    const applied = nes(root, 'apply', output, '--registry', registry, '--force', '--dry-run');
    expect(applied.status, applied.stderr).toBe(0);
  });
  it('reports verified compliance separately from unresolved readings without generating an empty plan', () => {
    const tooling = JSON.parse(readFileSync(join(registry, 'artifacts/standards/typescript/tooling.json'), 'utf8')) as Record<string, string>;
    for (const unresolved of [false, true]) {
      const root = project({ ...conforming(),
        'tsconfig.json': unresolved ? json({ extends: '@missing/base' }) : json({ compilerOptions: { ...options, isolatedModules: true } }),
        'package.json': json({ name: 'fixture', scripts: { lint: 'eslint . --max-warnings 0' }, devDependencies: tooling }),
        'AGENTS.md': 'Keep existing rules.\n', '.claude/rules/typescript.md': 'Keep existing rules.\n',
        '.agents/skills/nes-doctor-typescript/SKILL.md': 'Keep existing skill.\n',
        '.claude/skills/nes-doctor-typescript/SKILL.md': 'Keep existing skill.\n',
        'nes-typescript-plan.json': 'Keep existing plan.\n'
      });
      const listed = nes(root, 'plan', 'ts', '--registry', registry, '--list', '--scope', 'project');
      expect(listed.status, listed.stderr).toBe(0);
      expect(JSON.parse(listed.stdout)).toEqual([]);
      const result = nes(root, 'plan', 'ts', '--registry', registry, '--scope', 'project');
      expect(result.status, result.stderr).toBe(0);
      expect(result.stdout).toContain('No actionable items available. No plan was written.');
      expect(result.stdout.includes('Project is already compliant')).toBe(!unresolved);
      expect(result.stdout).toContain('Requirements still needing changes or review:');
      expect(readFileSync(join(root, 'nes-typescript-plan.json'), 'utf8')).toBe('Keep existing plan.\n');
    }
  });
  it.each([{}, { NO_COLOR: '1' }, { NO_COLOR: '' }])('prints a readable plan summary without ANSI in redirected output: %j', environment => {
    const root = project({});
    const output = planPath(); temporary.push(dirname(output));
    const result = spawnSync(process.execPath, [entry, 'plan', 'ts', '--registry', registry, '--include', 'skill:claude-code', '--scope', 'project', '--output', output], {
      cwd: root, encoding: 'utf8', env: { ...process.env, FORCE_COLOR: '1', ...environment }
    });
    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toContain('Plan saved\n  ' + output);
    expect(result.stdout).toContain('1 choice selected | 1 file change planned');
    expect(result.stdout).toContain('Claude Code | project scope');
    expect(result.stdout).toContain(join(root, '.claude', 'skills', 'nes-doctor-typescript', 'SKILL.md'));
    expect(result.stdout).not.toContain('--- /dev/null');
    expect(result.stdout).not.toContain('# NES Doctor: TypeScript');
    expect(result.stdout + result.stderr).not.toContain('\u001b[');
  });
  it('preserves JSONC comments, trailing commas, CRLF, final-newline absence and unrelated options', () => {
    const original = '{\r\n\t// Preserve this explanation.\r\n\t"compilerOptions": {\r\n\t\t"strict": false,\r\n\t\t"target": "ES2022",\r\n\t},\r\n}';
    const { root, plan } = generate({ 'tsconfig.json': original }, '--include', 'TS-CMP-001', '--include', 'TS-CMP-002');
    const change = plan.project.changes[0]!;
    expect(change.content).toContain('// Preserve this explanation.');
    expect(change.content).toContain('"strict": true');
    expect(change.content).toContain('"target": "ES2022"');
    expect(change.content).toContain('"noUncheckedIndexedAccess": true');
    expect(change.content!.replaceAll('\r\n', '')).not.toContain('\n');
    expect(change.content!.endsWith('\n')).toBe(false);
    expect(readFileSync(join(root, 'tsconfig.json'), 'utf8')).toBe(original);
  });
  it('follows declared conventions for new files and keeps conforming inherited configurations untouched', () => {
    const { plan } = generate({ '.editorconfig': '[*]\nindent_style = tab\nend_of_line = crlf\ninsert_final_newline = false\n' }, '--include', 'TS-CMP-001');
    const content = plan.project.changes[0]!.content!;
    expect(content).toContain('\r\n\t"compilerOptions"');
    expect(content.endsWith('\n')).toBe(false);
    const result = generate({
      'tsconfig.base.json': json({ compilerOptions: { strict: true } }),
      'packages/good/tsconfig.json': json({ extends: '../../tsconfig.base.json' }),
      'packages/good/index.ts': 'export const good = true;\n',
      'packages/bad/tsconfig.json': json({ compilerOptions: { strict: false } }),
      'packages/bad/index.ts': 'export const bad = true;\n'
    }, '--include', 'TS-CMP-001');
    expect(result.plan.project.changes.map(change => change.path)).toEqual(['packages/bad/tsconfig.json']);
  });
  it('defaults artifact scope to user and reads only the prospective artifact destinations', () => {
    const root = project({});
    const home = project({});
    const output = planPath(); temporary.push(dirname(output));
    const result = spawnSync(process.execPath, [entry, 'plan', 'ts', '--registry', registry, '--include', 'skill:codex', '--output', output], {
      cwd: root, encoding: 'utf8', env: { ...process.env, HOME: home, USERPROFILE: home }
    });
    expect(result.status, result.stderr).toBe(0);
    const plan = JSON.parse(readFileSync(output, 'utf8')) as AdoptionPlan;
    expect(plan.artifacts[0]!.scope).toBe('user');
    expect(plan.artifacts[0]!.plan.changes[0]!.path).toBe('.agents/skills/nes-doctor-typescript/SKILL.md');
    expect(JSON.stringify(plan)).not.toContain(home);
    expect(readdirSync(root)).toEqual([]);
    expect(readdirSync(home)).toEqual([]);
  });
  it('excludes unsafe and unresolved configuration from available actions', () => {
    for (const content of ['{"compilerOptions":{"strict":false,"strict":true}}', '{"__proto__":{},"compilerOptions":{}}', '{"compilerOptions":']) {
      const root = project({ 'tsconfig.json': content });
      const listed = nes(root, 'plan', 'ts', '--registry', registry, '--list');
      expect(listed.status, listed.stderr).toBe(0);
      expect(JSON.parse(listed.stdout)).not.toEqual(expect.arrayContaining([expect.objectContaining({ id: 'TS-CMP-001' })]));
      expect(nes(root, 'plan', 'ts', '--registry', registry, '--include', 'TS-CMP-001').status).toBe(64);
      expect(readFileSync(join(root, 'tsconfig.json'), 'utf8')).toBe(content);
    }
    const root = project({ 'tsconfig.json': json({ extends: '@missing/base' }) });
    const listed = nes(root, 'plan', 'ts', '--registry', registry, '--list');
    expect(JSON.parse(listed.stdout)).not.toEqual(expect.arrayContaining([expect.objectContaining({ id: 'TS-CMP-001' })]));
  });
  it('does not replace dependencies, executable lint configurations or compound scripts', () => {
    const files = { 'tsconfig.json': '{}\n', 'eslint.config.mjs': 'export default await buildConfiguration();\n',
      'package.json': json({ scripts: { lint: 'custom-lint && eslint .' }, devDependencies: { typescript: 'workspace:*' } }) };
    const root = project(files);
    const listed = nes(root, 'plan', 'ts', '--registry', registry, '--list');
    const ids = (JSON.parse(listed.stdout) as { id: string }[]).map(choice => choice.id);
    expect(ids).toContain('libraries');
    expect(ids).not.toContain('TS-LNT-001');
    expect(ids).not.toContain('TS-LNT-003');
    const { plan } = generate(files, '--include', 'libraries');
    expect(plan.project.changes.find(c => c.path === 'eslint.config.mjs')).toBeUndefined();
    const manifest = JSON.parse(plan.project.changes.find(c => c.path === 'package.json')!.content!);
    expect(manifest.devDependencies.typescript).toBe('workspace:*');
    expect(manifest.scripts.lint).toBe('custom-lint && eslint .');
    expect(plan.project.limitations!.map(l => l.code)).toContain('DEPENDENCY_VERSION_PRESERVED');
  });
  it('writes an explicit empty selection only when an output document is requested', () => {
    const root = project({});
    const args = ['plan', 'ts', '--registry', registry, '--include', 'none'];
    expect(nes(root, ...args).status).toBe(0);
    expect(readdirSync(root)).toEqual([]);
    expect(nes(root, ...args, '--output', 'nes-typescript-plan.json').status).toBe(0);
    const path = join(root, 'nes-typescript-plan.json');
    const before = readFileSync(path, 'utf8');
    const plan = JSON.parse(before) as AdoptionPlan;
    expect(plan.project.changes).toEqual([]);
    expect(plan.artifacts).toEqual([]);
    expect(nes(root, ...args, '--output', 'nes-typescript-plan.json').status).toBe(1);
    expect(readFileSync(path, 'utf8')).toBe(before);
  });
  it('defaults unattended plans to .nes and requires explicit approval for ignore edits', () => {
    const before = '{"compilerOptions":{"strict":false}}\n';
    const root = project({ 'tsconfig.json': before });
    const result = nes(root, 'plan', 'ts', '--registry', registry, '--include', 'TS-CMP-001');
    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toContain('nes apply ".nes/nes-typescript-plan.json"');
    expect(result.stdout).toContain('The plan directory is not ignored.');
    expect(readdirSync(root).sort()).toEqual(['.nes', 'tsconfig.json']);
    expect(readFileSync(join(root, 'tsconfig.json'), 'utf8')).toBe(before);
    expect(validateAdoptionPlan(JSON.parse(readFileSync(join(root, '.nes/nes-typescript-plan.json'), 'utf8'))).valid).toBe(true);
  });
  it('adds the requested ignore rule, warns about the resulting Git change and leaves proposals unapplied', () => {
    const root = project({ 'tsconfig.json': '{"compilerOptions":{"strict":false}}\n', '.gitignore': '# Keep\r\nnode_modules/\r\n' });
    const result = nes(root, 'plan', 'ts', '--registry', registry, '--include', 'TS-CMP-001', '--add-to-gitignore');
    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toContain('Commit that change before applying without --force.');
    expect(readFileSync(join(root, '.gitignore'), 'utf8')).toBe('# Keep\r\nnode_modules/\r\n/.nes/\r\n');
    expect(readFileSync(join(root, 'tsconfig.json'), 'utf8')).toContain('false');
    expect(nes(root, 'plan', 'ts', '--registry', registry, '--include', 'TS-CMP-001', '--output', '.nes/another.json', '--add-to-gitignore').status).toBe(0);
    expect(readFileSync(join(root, '.gitignore'), 'utf8').match(/\/\.nes\//g)).toHaveLength(1);
  });
  it('keeps an already ignored default plan out of Git so apply can preview without force', () => {
    const root = project({ '.gitignore': '/.nes/\n', 'tsconfig.json': '{"compilerOptions":{"strict":false}}\n' });
    const git = (...args: string[]) => spawnSync('git', ['-c', 'core.fsmonitor=false', '-c', 'core.hooksPath=' + join(root, '.git/no-hooks'), '-c', 'user.name=NES fixture', '-c', 'user.email=fixture@example.invalid', ...args], { cwd: root, encoding: 'utf8' });
    expect(git('init', '-q').status).toBe(0);
    expect(git('add', '.gitignore', 'tsconfig.json').status).toBe(0);
    expect(git('commit', '-qm', 'Fixture baseline').status).toBe(0);
    const planned = nes(root, 'plan', 'ts', '--registry', registry, '--include', 'TS-CMP-001');
    expect(planned.status, planned.stderr).toBe(0);
    expect(planned.stdout).not.toContain('not ignored');
    expect(git('status', '--porcelain').stdout).toBe('');
    const applied = nes(root, 'apply', '.nes/nes-typescript-plan.json', '--registry', registry, '--dry-run');
    expect(applied.status, applied.stderr).toBe(0);
    expect(applied.stdout).toContain('~ MODIFY  tsconfig.json');
    expect(git('diff', '--cached', '--quiet').status).toBe(0);
  });
  it('accepts another directory and retains exact --output paths without touching gitignore', () => {
    const root = project({});
    const outside = project({});
    const directory = join(outside, 'plans');
    const result = nes(root, 'plan', 'ts', '--registry', registry, '--include', 'TS-CMP-001', '--directory', directory);
    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toContain('nes apply ' + JSON.stringify(join(directory, 'nes-typescript-plan.json')));
    expect(readdirSync(root)).toEqual([]);
    const exact = join(outside, 'nested/exact.json');
    expect(nes(root, 'plan', 'ts', '--registry', registry, '--include', 'TS-CMP-001', '--output', exact).status).toBe(0);
    expect(validateAdoptionPlan(JSON.parse(readFileSync(exact, 'utf8'))).valid).toBe(true);
    expect(nes(root, 'plan', 'ts', '--registry', registry, '--include', 'TS-CMP-001', '--directory', directory, '--output', exact).status).toBe(64);
    expect(nes(root, 'plan', 'ts', '--registry', registry, '--list', '--add-to-gitignore').status).toBe(64);
    expect(nes(root, 'plan', 'ts', '--registry', registry, '--include', 'TS-CMP-001', '--output', join(outside, 'invalid.json'), '--add-to-gitignore').status).toBe(64);
    expect(readdirSync(root)).toEqual([]);
  });
  it('refuses occupied output paths after discovery and before action selection', () => {
    const root = project({ '.nes/nes-typescript-plan.json': 'Keep the existing plan.\n', 'custom.json': 'Keep the custom file.\n' });
    for (const [name, flags] of [['.nes/nes-typescript-plan.json', []], ['custom.json', ['--output', 'custom.json']]] as const) {
      const result = nes(root, 'plan', 'ts', '--registry', registry, ...flags);
      expect(result.status).toBe(1);
      expect(result.stderr).toContain('Plan output already exists: ' + join(root, name));
      expect(result.stderr).toContain('--output <path>');
      expect(result.stderr).not.toContain('Unknown category');
      expect(result.stderr).not.toContain('Without a terminal');
      expect(result.stdout).toBe('');
    }
    expect(readFileSync(join(root, '.nes/nes-typescript-plan.json'), 'utf8')).toBe('Keep the existing plan.\n');
    expect(readFileSync(join(root, 'custom.json'), 'utf8')).toBe('Keep the custom file.\n');
    expect(nes(root, 'plan', 'ts', '--registry', registry, '--list').status).toBe(0);
  });
  it('treats dangling symlinks and directories as occupied output paths', () => {
    const root = project({});
    symlinkSync(join(root, 'missing.json'), join(root, 'linked.json'));
    mkdirSync(join(root, 'directory.json'));
    for (const name of ['linked.json', 'directory.json']) {
      const result = nes(root, 'plan', 'ts', '--registry', registry, '--output', name);
      expect(result.status).toBe(1);
      expect(result.stderr).toContain('Plan output already exists: ' + join(root, name));
    }
  });
  it('keeps artifact conflicts and unsafe destinations out of the plan', () => {
    const outside = project({});
    const root = project({ 'AGENTS.md': 'Existing instructions.\n' });
    symlinkSync(outside, join(root, '.agents'), 'dir');
    const output = planPath(); temporary.push(dirname(output));
    const result = nes(root, 'plan', 'ts', '--registry', registry, '--include', 'skill:codex', '--include', 'rule:codex', '--scope', 'project', '--output', output);
    expect(result.status, result.stderr).toBe(64);
    expect(result.stderr).toContain('unavailable actionable plan choice');
    const listed = nes(root, 'plan', 'ts', '--registry', registry, '--list', '--scope', 'project');
    const ids = (JSON.parse(listed.stdout) as { id: string }[]).map(choice => choice.id);
    expect(ids).not.toContain('skill:codex');
    expect(ids).not.toContain('rule:codex');
    expect(readdirSync(dirname(output))).toEqual([]);
    expect(readdirSync(outside)).toEqual([]);
    expect(readFileSync(join(root, 'AGENTS.md'), 'utf8')).toBe('Existing instructions.\n');
  });
  it('rejects invalid selections, conflicting flags, unknown categories and planned output collisions', () => {
    const root = project({});
    for (const flags of [['--include', 'nope'], ['--include', 'none', '--include', 'libraries'], ['--all', '--include', 'libraries'], ['--all', '--category', 'nope'], ['--all', '--output', 'tsconfig.json']]) {
      expect(nes(root, 'plan', 'ts', '--registry', registry, ...flags).status).toBe(64);
    }
    expect(readdirSync(root)).toEqual([]);
  });
  it('produces no new changes after its project and artifact contents have been adopted', () => {
    const { root, plan } = generate({}, '--all', '--scope', 'project');
    for (const change of [...plan.project.changes, ...plan.artifacts.flatMap(a => a.plan.changes)]) {
      mkdirSync(dirname(join(root, change.path)), { recursive: true });
      writeFileSync(join(root, change.path), change.content!);
    }
    const output = planPath(); temporary.push(dirname(output));
    const result = nes(root, 'plan', 'ts', '--registry', registry, '--all', '--scope', 'project', '--output', output);
    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toContain('Project is already compliant with the automatically checked requirements');
    expect(result.stdout).toContain('No actionable items available. No plan was written.');
    expect(result.stdout).not.toContain('\nnes apply ');
    expect(readdirSync(dirname(output))).toEqual([]);
    const listed = nes(root, 'plan', 'ts', '--registry', registry, '--list', '--scope', 'project');
    expect(JSON.parse(listed.stdout)).toEqual([]);
  });
  it('rejects tampered domain context, report versions and artifact target traversal', () => {
    const { plan } = generate({}, '--include', 'skill:claude-code', '--scope', 'project');
    const invalidDomain = structuredClone(plan); invalidDomain.domain = 'other';
    expect(validateAdoptionPlan(invalidDomain).valid).toBe(false);
    const invalidVersion = structuredClone(plan); invalidVersion.project.versions.engine = '99.0.0';
    expect(validateAdoptionPlan(invalidVersion).valid).toBe(false);
    const invalidPath = structuredClone(plan); invalidPath.artifacts[0]!.plan.changes[0]!.path = '../escape';
    expect(validateAdoptionPlan(invalidPath).valid).toBe(false);
    const invalidTarget = structuredClone(plan); invalidTarget.artifacts[0]!.plan.changes[0]!.path = 'package.json';
    expect(validateAdoptionPlan(invalidTarget).valid).toBe(false);
  });
});

describe('nes requirements', () => {
  it('lists and shows canonical requirements with semantic guidance', () => {
    const root = project({});
    const list = nes(root, 'requirements', 'list', 'ts', '--registry', registry, '--category', 'linting');
    expect(list.stdout.trim().split('\n').map(line => line.split(' ')[0])).toEqual(['TS-LNT-001', 'TS-LNT-002', 'TS-LNT-003', 'TS-LNT-004']);
    const show = nes(root, 'requirements', 'show', 'TS-DOC-004', '--registry', registry, '--format', 'json');
    const [requirement] = JSON.parse(show.stdout) as { assessment: { strategies: { type: string; guidance?: string[] }[] } }[];
    expect(requirement!.assessment.strategies.find(s => s.type === 'semantic')?.guidance?.length).toBeGreaterThan(0);
    expect(nes(root, 'requirements', 'show', 'TS-XXX-999', '--registry', registry).status).toBe(64);
  });
});

describe('nes report validate', () => {
  it('validates original and derived reports against their source', () => {
    const root = project(conforming());
    const directory = dirname(registry);
    const original = join(directory, 'original.json');
    expect(nes(root, 'doctor', 'ts', '--registry', registry, '--format', 'json', '--output', original).status).toBe(0);
    expect(nes(root, 'report', 'validate', original, '--registry', registry).status).toBe(0);
    const report = JSON.parse(readFileSync(original, 'utf8')) as DiagnosticReport;
    const derived = { ...report, id: report.id + '-derived', derivedFrom: report.id, limitations: [...report.limitations, { code: 'SNAPSHOT_UNVERIFIED', message: 'Snapshot consistency was not verified.' }] };
    const derivedPath = join(directory, 'derived.json');
    writeFileSync(derivedPath, JSON.stringify(derived));
    const valid = nes(root, 'report', 'validate', derivedPath, '--original', original, '--registry', registry);
    expect(valid.status).toBe(0);
    expect(valid.stdout).toContain('Report is valid.');
    derived.assessments = derived.assessments.slice(1);
    writeFileSync(derivedPath, JSON.stringify(derived));
    const invalid = nes(root, 'report', 'validate', derivedPath, '--original', original, '--registry', registry);
    expect(invalid.status).toBe(1);
    expect(invalid.stdout).toContain('SOURCE_CHANGED');
  });
});

describe('nes apply and install', () => {
  function generate(root: string, ...selections: string[]): string {
    const directory = mkdtempSync(join(tmpdir(), 'nes-application-plan-')); temporary.push(directory);
    const output = join(directory, 'reviewed plan.json');
    const result = nes(root, 'plan', 'ts', '--registry', registry, '--output', output, ...selections.flatMap(id => ['--include', id]));
    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toContain('\nNext step: review and apply the plan\n\nnes apply ' + JSON.stringify(output) + ' --registry ' + JSON.stringify(registry) + '\n\nLists the files and asks for confirmation before making changes. Use --diff to inspect the full diff.\n\n');
    expect(result.stdout).not.toContain('Applying plans is not available yet.');
    return output;
  }
  it('previews, requires unattended approval, applies and rejects stale plans', () => {
    const root = project({ 'tsconfig.json': '{"compilerOptions":{"strict":false}}\n' });
    const output = generate(root, 'TS-CMP-001');
    const preview = nes(root, 'apply', output, '--registry', registry, '--dry-run', '--force');
    expect(preview.status, preview.stderr).toBe(0);
    expect(preview.stdout).toContain('~ MODIFY  tsconfig.json');
    expect(preview.stdout).toContain('1 file: 0 to create, 1 to modify, 0 to delete');
    expect(preview.stdout).not.toContain('+++ b/');
    expect(preview.stdout).not.toMatch(/"strict"\s*:\s*true/);
    expect(preview.stdout).not.toContain('Next steps (manual)');
    const detailed = nes(root, 'apply', output, '--registry', registry, '--dry-run', '--force', '--diff');
    expect(detailed.status, detailed.stderr).toBe(0);
    expect(detailed.stdout).toContain('+++ b/tsconfig.json');
    expect(detailed.stdout).toMatch(/"strict"\s*:\s*true/);
    expect(readFileSync(join(root, 'tsconfig.json'), 'utf8')).toContain('false');
    expect(nes(root, 'apply', output, '--registry', registry, '--force').status).toBe(64);
    expect(nes(root, 'apply', output, '--registry', registry, '--yes').status).toBe(1);
    const applied = nes(root, 'apply', output, '--registry', registry, '--yes', '--force');
    expect(applied.status, applied.stderr).toBe(0);
    expect(applied.stdout).toContain('Applied: 1 file modified.');
    expect(applied.stdout.indexOf('Next steps (manual)')).toBeGreaterThan(applied.stdout.indexOf('Applied:'));
    expect(readFileSync(join(root, 'tsconfig.json'), 'utf8')).toContain('true');
    const stale = nes(root, 'apply', output, '--registry', registry, '--yes', '--force');
    expect(stale.status).toBe(1); expect(stale.stderr).toContain('PRECONDITION_MISMATCH');
  });
  it('installs exactly one library and preserves existing versions on repeat installation', () => {
    const root = project({ 'package.json': '{"name":"fixture"}\n' });
    const result = nes(root, 'install', 'library', 'typescript', '--registry', registry, '--yes', '--force');
    expect(result.status, result.stderr).toBe(0);
    expect(result.stdout).toContain('~ MODIFY  package.json');
    expect(result.stdout).toContain('Applied: 1 file modified.');
    expect(result.stdout.indexOf('Run your package manager')).toBeGreaterThan(result.stdout.indexOf('Applied:'));
    const manifest = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8')) as { devDependencies: Record<string, string> };
    expect(Object.keys(manifest.devDependencies)).toEqual(['typescript']);
    const original = readFileSync(join(root, 'package.json'), 'utf8');
    expect(nes(root, 'install', 'library', 'typescript', '--registry', registry, '--yes', '--force').status).toBe(0);
    expect(readFileSync(join(root, 'package.json'), 'utf8')).toBe(original);
    expect(readdirSync(root)).toEqual(['package.json']);
  });
  it('installs a selected project skill without applying unrelated configuration', () => {
    const root = project({});
    const args = ['install', 'skill', 'nes-doctor-typescript', '--registry', registry, '--host', 'codex', '--scope', 'project', '--force'];
    const preview = nes(root, ...args, '--dry-run');
    expect(preview.status, preview.stderr).toBe(0);
    expect(preview.stdout).toContain('+ CREATE  .agents/skills/nes-doctor-typescript/SKILL.md');
    expect(preview.stdout).not.toContain('name: nes-doctor-typescript');
    expect(preview.stdout).not.toContain('@@ ');
    const detailed = nes(root, ...args, '--dry-run', '--diff');
    expect(detailed.status, detailed.stderr).toBe(0);
    expect(detailed.stdout).toContain('name: nes-doctor-typescript');
    expect(readdirSync(root)).toEqual([]);
    const first = nes(root, ...args, '--yes');
    expect(first.status, first.stderr).toBe(0);
    const content = readFileSync(join(root, '.agents/skills/nes-doctor-typescript/SKILL.md'), 'utf8');
    expect(content).toContain('nes-doctor-typescript');
    expect(readdirSync(root)).toEqual(['.agents']);
    const second = nes(root, ...args, '--yes');
    expect(second.status, second.stderr).toBe(0);
    expect(second.stdout).not.toContain('new file');
    expect(readFileSync(join(root, '.agents/skills/nes-doctor-typescript/SKILL.md'), 'utf8')).toBe(content);
  });
  it('rejects invalid plans, unknown artifacts and unsupported Codex rule scope', () => {
    const root = project({ 'bad.json': '{"domain":"typescript"}' });
    expect(nes(root, 'apply', 'bad.json', '--registry', registry, '--yes', '--force').status).toBe(1);
    for (const [type, id] of [['library', 'unknown'], ['skill', 'unknown'], ['unknown', 'typescript']]) {
      expect(nes(root, 'install', type!, id!, '--registry', registry, '--yes', '--force').status).toBe(64);
    }
    expect(nes(root, 'install', 'rule', 'typescript', '--registry', registry, '--yes', '--force').status).toBe(64);
    const rule = nes(root, 'install', 'rule', 'typescript', '--scope', 'project', '--registry', registry, '--yes', '--force');
    expect(rule.status, rule.stderr).toBe(0);
    expect(readFileSync(join(root, 'AGENTS.md'), 'utf8')).toContain('TypeScript');
  });
});
