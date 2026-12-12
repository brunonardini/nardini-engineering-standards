import { randomUUID } from 'node:crypto';
import type { AdoptionPlan } from '../generated/adoption-plan.js';
import type { DiagnosticReport } from '../generated/diagnostic-report.js';
import { changePlan, plannedChange, readPlanFile, toolingVersions } from './plan.js';
import type { PlanChoice, PlanOptions, PlanningContext } from './plan.js';
import { readJsonObject, setJsonProperty } from './json-edits.js';
import { styleNewText } from './text-style.js';

const FLAGS: Record<string, Record<string, unknown>> = {
  'TS-CMP-001': { strict: true },
  'TS-CMP-002': { noUncheckedIndexedAccess: true },
  'TS-CMP-003': { exactOptionalPropertyTypes: true },
  'TS-CMP-004': { noImplicitOverride: true, noFallthroughCasesInSwitch: true, noImplicitReturns: true },
  'TS-MOD-002': { verbatimModuleSyntax: true },
  'TS-MOD-003': { isolatedModules: true }
};

export function typescriptChoices(context: PlanningContext, report: DiagnosticReport): PlanChoice[] {
  const selected = new Set(report.requirements.map(requirement => requirement.id));
  const choices: PlanChoice[] = context.domain.requirements.filter(requirement => selected.has(requirement.id) &&
    (Object.hasOwn(FLAGS, requirement.id) || ['TS-MOD-001', 'TS-LNT-001', 'TS-LNT-002', 'TS-LNT-003', 'TS-LNT-004'].includes(requirement.id)))
    .map(requirement => ({ id: requirement.id, title: requirement.id + ': ' + requirement.title, requirementIds: [requirement.id] }));
  const lintIds = ['TS-LNT-001', 'TS-LNT-002'].filter(id => selected.has(id));
  if (selected.has('TS-CMP-001') || lintIds.length) choices.push({ id: 'libraries', title: 'Add missing development dependencies (keep existing versions)', requirementIds: [...(selected.has('TS-CMP-001') ? ['TS-CMP-001'] : []), ...lintIds] });
  const ids = [...selected];
  if (context.registry.artifacts.has('skills/nes-doctor-typescript/SKILL.md')) {
    for (const host of ['codex', 'claude-code']) choices.push({ id: 'skill:' + host, title: 'Install nes-doctor-typescript for ' + host, requirementIds: ids });
  }
  if (context.registry.artifacts.has('rules/typescript/README.md')) {
    for (const host of ['codex', 'claude-code']) choices.push({ id: 'rule:' + host, title: 'Install TypeScript rules for ' + host, requirementIds: ids });
  }
  return choices;
}

/**
 * Plan supported TypeScript configuration edits without executing project code.
 * Existing executable lint configurations and semantic source fixes remain explicit limitations.
 */
export async function planTypeScript(options: PlanOptions, report: DiagnosticReport): Promise<AdoptionPlan> {
  const plan = changePlan(options);
  const adoption: AdoptionPlan = { schemaVersion: '1.0.0', id: randomUUID(), domain: options.domain.id, report,
    selections: [...new Set(options.selections)], project: plan, artifacts: [] };
  const selected = new Set(options.selections);
  const requirements = new Set(report.requirements.map(r => r.id));
  const limitation = (code: string, message: string, requirementId?: string): void => {
    plan.limitations!.push({ code, message, ...(requirementId ? { requirementId } : {}) });
  };
  const versions = selected.has('libraries') ? toolingVersions(options.registry) : {};
  const needs = (id: string): boolean => selected.has(id) && !report.assessments.filter(a => a.requirementId === id).every(a => a.status === 'PASS');
  const put = async (path: string, content: string, ids: string[]): Promise<void> => {
    const before = await readPlanFile(options.project.root, path);
    const change = plannedChange(path, before, before === null ? styleNewText(options.project, path, content) : content, ids);
    if (change) plan.changes.push(change);
  };
  const configs = options.project.files.filter(path => /(^|\/)tsconfig\.json$/.test(path) && !/(^|\/)(__tests__|tests?|__mocks__)(\/|$)/.test(path));
  const compilerIds = [...selected].filter(id => Object.hasOwn(FLAGS, id) || id === 'TS-MOD-001');
  if (compilerIds.length) {
    for (const path of configs.length ? configs : ['tsconfig.json']) {
      try {
        const before = await readPlanFile(options.project.root, path);
        let text = before ?? '{}\n';
        const data = readJsonObject(path, text);
        const own = data.compilerOptions as Record<string, unknown> | undefined;
        // Unresolved inheritance must not be shadowed by guesses.
        if (data.extends && report.assessments.some(a => compilerIds.includes(a.requirementId) && ['ERROR', 'REVIEW_REQUIRED', 'NOT_EVALUATED'].includes(a.status))) {
          limitation('CONFIG_INHERITANCE_UNRESOLVED', 'Review inherited configuration before changing ' + path + '.');
          continue;
        }
        const reasons: string[] = [];
        for (const id of compilerIds) {
          if (!needs(id)) continue;
          const observations = report.assessments.filter(assessment => assessment.requirementId === id);
          // A failure in one workspace must not flatten already conforming inherited settings elsewhere.
          if (before !== null && observations.some(assessment => assessment.findings.length) &&
            !observations.some(assessment => assessment.findings.some(finding => finding.location?.file === path))) continue;
          let flags = FLAGS[id];
          if (id === 'TS-MOD-001') {
            const parent = path.includes('/') ? path.slice(0, path.lastIndexOf('/') + 1) : '';
            const bundler = options.project.files.some(file => file.startsWith(parent) && /^(?:vite|webpack|rollup|rolldown|esbuild|rspack|next|nuxt|astro|svelte|remix|parcel)\.config\.[cm]?[jt]s$|^\.parcelrc$/.test(file.slice(parent.length)));
            if (!bundler && own?.module && !/^node(?:\d+|next)$/i.test(String(own.module))) {
              limitation('MODULE_RUNTIME_REVIEW', 'Confirm the runtime before changing module settings in ' + path + '.', id);
              continue;
            }
            flags = bundler ? { module: 'ESNext', moduleResolution: 'Bundler' } : { module: 'NodeNext', moduleResolution: 'NodeNext' };
          }
          for (const [key, value] of Object.entries(flags ?? {})) {
            if (id === 'TS-CMP-001' && own && Object.entries(own).some(([name, setting]) => ['noImplicitAny', 'strictNullChecks', 'strictFunctionTypes', 'strictBindCallApply', 'strictPropertyInitialization', 'noImplicitThis', 'alwaysStrict', 'strictBuiltinIteratorReturn'].includes(name) && setting === false)) {
              limitation('STRICT_OVERRIDES_REVIEW', 'Explicit strict sub-options in ' + path + ' require review.', id);
            }
            const current = readJsonObject(path, text).compilerOptions as Record<string, unknown> | undefined;
            if (current?.[key] !== value) { text = setJsonProperty(path, text, ['compilerOptions', key], value); reasons.push(id); }
          }
        }
        if (reasons.length) {
          await put(path, text, reasons);
          plan.instructions.push({ type: 'manual', description: 'Review compiler errors exposed by the changed options in ' + path + '; NES does not run the compiler.' });
        }
      } catch (error) { limitation('CONFIG_EDIT_UNSUPPORTED', path + ': ' + (error instanceof Error ? error.message : String(error))); }
    }
  }

  const lintTypeScript = needs('TS-LNT-001');
  const lintTSDoc = needs('TS-LNT-002');
  const lintConfigs = options.project.files.filter(path => /^(eslint\.config\.|\.eslintrc)/.test(path));
  if (lintTypeScript || lintTSDoc) {
    if (lintConfigs.length) limitation('LINT_CONFIG_REVIEW', 'Existing ESLint configuration is preserved. Integrate the selected rules manually: ' + lintConfigs.join(', '));
    else {
      const content = (lintTypeScript ? "import tseslint from 'typescript-eslint';\n" : '') + (lintTSDoc ? "import tsdoc from 'eslint-plugin-tsdoc';\n" : '') +
        '\nexport default [\n' + (lintTypeScript ? '  ...tseslint.configs.recommended,\n' : '') +
        (lintTSDoc ? "  { files: ['**/*.{ts,tsx,mts,cts}'], plugins: { tsdoc }, rules: { 'tsdoc/syntax': 'error' } },\n" : '') + '];\n';
      await put('eslint.config.mjs', content, [...(lintTypeScript ? ['TS-LNT-001'] : []), ...(lintTSDoc ? ['TS-LNT-002'] : [])]);
      if (!selected.has('libraries')) plan.instructions.push({ type: 'manual', description: 'Ensure ESLint and the plugins imported by eslint.config.mjs are installed before running lint.' });
    }
  }

  if (selected.has('libraries') || needs('TS-LNT-003') || needs('TS-LNT-004')) {
    try {
      const before = await readPlanFile(options.project.root, 'package.json');
      let text = before ?? '{}\n';
      // package.json is strict JSON, unlike tsconfig.json.
      const parsed = parseManifest(text);
      const reasons: string[] = [];
      if (selected.has('libraries')) {
        const dependencies = { ...(parsed.dependencies as Record<string, unknown> ?? {}), ...(parsed.devDependencies as Record<string, unknown> ?? {}) };
        for (const [name, version] of Object.entries(versions)) {
          if (options.libraryNames && !options.libraryNames.includes(name)) continue;
          const id = name === 'typescript' ? 'TS-CMP-001' : name === 'eslint-plugin-tsdoc' ? 'TS-LNT-002' : 'TS-LNT-001';
          if (!requirements.has(id)) continue;
          if (Object.hasOwn(dependencies, name)) {
            limitation('DEPENDENCY_VERSION_PRESERVED', 'Existing dependency ' + name + ' is preserved; its version compatibility was not verified.', id);
            continue;
          }
          text = setJsonProperty('package.json', text, ['devDependencies', name], version);
          reasons.push(id);
        }
      }
      const scripts = parsed.scripts as Record<string, unknown> | undefined;
      const lint = scripts?.lint;
      if (!lint && (needs('TS-LNT-004') || needs('TS-LNT-003'))) {
        text = setJsonProperty('package.json', text, ['scripts', 'lint'], needs('TS-LNT-003') ? 'eslint . --max-warnings 0' : 'eslint .');
        reasons.push(needs('TS-LNT-004') ? 'TS-LNT-004' : 'TS-LNT-003');
      } else if (needs('TS-LNT-003') && typeof lint === 'string' && /^eslint(?:\s+[^;&|`$<>\\\n\r]+)?$/.test(lint) && !lint.includes('--max-warnings')) {
        text = setJsonProperty('package.json', text, ['scripts', 'lint'], lint + ' --max-warnings 0'); reasons.push('TS-LNT-003');
      } else if (needs('TS-LNT-003')) limitation('LINT_SCRIPT_REVIEW', 'Review the existing lint script instead of rewriting a compound or conflicting command.', 'TS-LNT-003');
      if (reasons.length) {
        await put('package.json', text, reasons);
        if (selected.has('libraries')) plan.instructions.push({ type: 'manual', description: 'Run your package manager install command to install dependencies and update the lockfile. Review lifecycle scripts before running it.' });
      }
    } catch (error) { limitation('MANIFEST_EDIT_UNSUPPORTED', error instanceof Error ? error.message : String(error)); }
  }

  const allIds = [...requirements];
  for (const choice of selected) {
    if (!choice.startsWith('skill:') && !choice.startsWith('rule:')) continue;
    const [type, host] = choice.split(':') as ['skill' | 'rule', 'codex' | 'claude-code'];
    const scope = options.hostScope ?? 'user';
    if (type === 'rule' && host === 'codex' && scope === 'user') {
      limitation('RULE_SCOPE_UNSUPPORTED', 'Codex rules are supported only in project scope; select --scope project.'); continue;
    }
    const artifact = { id: type === 'skill' ? 'nes-doctor-typescript' : 'typescript', type, host, scope, plan: changePlan(options) };
    const root = scope === 'project' ? options.project.root : options.home;
    const prefix = 'skills/nes-doctor-typescript/';
    const files = type === 'skill' ? [...options.registry.artifacts].filter(([path]) => path.startsWith(prefix)) : [['rules/typescript/README.md', options.registry.artifacts.get('rules/typescript/README.md')!]];
    let conflict = false;
    for (const [source, content] of files) {
      const path = type === 'skill' ? (host === 'codex' ? '.agents/skills/' : '.claude/skills/') + 'nes-doctor-typescript/' + source!.slice(prefix.length)
        : host === 'codex' ? 'AGENTS.md' : '.claude/rules/typescript.md';
      try {
        const before = await readPlanFile(root, path);
        if (before !== null && before !== content) { limitation('ARTIFACT_CONFLICT', 'Existing ' + host + ' ' + scope + ' artifact is preserved: ' + path); conflict = true; continue; }
        const change = plannedChange(path, before, content!, allIds);
        if (change) artifact.plan.changes.push(change);
      } catch (error) { conflict = true; limitation('ARTIFACT_DESTINATION_UNSAFE', error instanceof Error ? error.message : String(error)); }
    }
    if (conflict) artifact.plan.changes = [];
    adoption.artifacts.push(artifact);
  }
  for (const assessment of report.assessments) {
    if (!['PASS', 'NOT_APPLICABLE'].includes(assessment.status) && /^TS-DOC-/.test(assessment.requirementId)) {
      limitation('DOCUMENTATION_REVIEW_REQUIRED', 'Source documentation is preserved; review the diagnosis for syntax or semantic remediation.', assessment.requirementId);
    }
  }
  return adoption;
}

function parseManifest(text: string): Record<string, unknown> {
  const value = readJsonObject('package.json', text);
  JSON.parse(text);
  return value;
}
