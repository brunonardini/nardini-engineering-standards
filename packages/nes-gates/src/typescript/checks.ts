import { dirname } from 'node:path';
import ts from 'typescript';
import type { Check, CheckContext, CheckFinding, CheckOutcome, Condition, Limitation, ProjectSnapshot } from '@nardini/nes-core';
import { analyze, declarationName, EXCLUSION_LABELS, plainText, signature } from './analysis.js';
import type { DocCommentInfo, ProjectAnalysis, TsconfigInfo } from './analysis.js';

interface UnitResult {
  unit: string;
  discovered: number;
  evaluated: number;
  excluded: number;
  exclusionReason?: string;
  /** Units that could not be evaluated reliably. */
  unresolved?: string[];
  violations: CheckFinding[];
  passEvidence: string;
  limitations?: Limitation[];
}

/**
 * Turn per-unit observations into a protocol-consistent outcome: violations
 * fail, unresolved units without violations require review, and only a complete
 * evaluation passes.
 */
function verification(result: UnitResult): CheckOutcome {
  const unresolved = result.unresolved ?? [];
  const covered = result.evaluated + result.excluded;
  const status = covered === result.discovered ? 'complete' : result.evaluated === 0 ? 'none' : 'partial';
  const limitations: Limitation[] = [...(result.limitations ?? [])];
  if (result.excluded) limitations.push({ code: 'EXCLUSION_REASON', message: result.exclusionReason ?? 'Units were excluded by the standard scope.' });
  if (unresolved.length) limitations.push({ code: 'UNRESOLVED_UNITS', message: 'Could not evaluate: ' + unresolved.join('; ') });
  return {
    status: result.violations.length ? 'FAIL' : unresolved.length ? 'REVIEW_REQUIRED' : 'PASS',
    findings: result.violations,
    evidence: [{ type: 'execution', description: result.passEvidence }],
    coverage: { status, unit: result.unit, discovered: result.discovered, evaluated: result.evaluated, excluded: result.excluded },
    ...(limitations.length ? { limitations } : {})
  };
}

function sourceScope(analysis: ProjectAnalysis): Pick<UnitResult, 'unit' | 'discovered' | 'evaluated' | 'excluded' | 'exclusionReason' | 'limitations'> {
  const excluded = [...analysis.excludedSources.values()].reduce((n, paths) => n + paths.length, 0);
  const reason = [...analysis.excludedSources].map(([key, paths]) => paths.length + ' ' + EXCLUSION_LABELS[key]).join(', ');
  return {
    unit: 'file', discovered: analysis.discoveredSources, evaluated: analysis.sources.length, excluded,
    exclusionReason: 'Excluded by the standard scope: ' + reason + '.',
    ...(analysis.tsdocConfigError ? { limitations: [{ code: 'TSDOC_CONFIG_INVALID', message: 'tsdoc.json is invalid; the default TSDoc configuration was used: ' + analysis.tsdocConfigError }] } : {})
  };
}

const at = (comment: DocCommentInfo, line = comment.line, column = comment.column) => ({ file: comment.file, line, column });

/** Empty deprecation messages are assessed by TS-DOC-003 at its own (SHOULD) level, not as syntax errors. */
const DELEGATED_MESSAGES = new Set(['tsdoc-missing-deprecation-message']);

const documentationSyntax: Check = {
  version: '1.0.0',
  run({ project }) {
    const analysis = analyze(project);
    const violations = analysis.comments.flatMap(comment => comment.messages.filter(message => !DELEGATED_MESSAGES.has(message.messageId)).map((message): CheckFinding => {
      const { line, character } = comment.sourceFile.getLineAndCharacterOfPosition(message.textRange.pos);
      return { kind: 'violation', message: message.unformattedText, location: at(comment, line + 1, character + 1),
        evidence: [{ type: 'diagnostic', code: message.messageId, description: 'TSDoc parser: ' + message.unformattedText }] };
    }));
    return verification({ ...sourceScope(analysis), violations, passEvidence: 'Parsed ' + analysis.comments.length + ' documentation comments in ' + analysis.sources.length + ' files with @microsoft/tsdoc.' });
  }
};

const documentationParameters: Check = {
  version: '1.0.0',
  run({ project }) {
    const analysis = analyze(project);
    const violations: CheckFinding[] = [];
    for (const comment of analysis.comments) {
      if (!comment.declaration) continue;
      const info = signature(comment.declaration);
      const report = (tag: string, name: string): void => {
        violations.push({ kind: 'violation', message: tag + ' "' + name + '" does not match any ' + (tag === '@param' ? 'parameter' : 'type parameter') + ' of the declaration.',
          location: at(comment), evidence: [{ type: 'source', description: 'Documented ' + tag + ' ' + name + ' is absent from the declaration signature.' }] });
      };
      if (info.parameters && !info.destructured) {
        for (const block of comment.docComment.params.blocks) {
          const name = block.parameterName.split('.')[0]!;
          if (name && !info.parameters.includes(name)) report('@param', block.parameterName);
        }
      }
      if (info.typeParameters) {
        for (const block of comment.docComment.typeParams.blocks) {
          if (block.parameterName && !info.typeParameters.includes(block.parameterName)) report('@typeParam', block.parameterName);
        }
      }
    }
    return verification({ ...sourceScope(analysis), violations, passEvidence: 'Compared parameter tags of ' + analysis.comments.filter(c => c.declaration).length + ' documented declarations with their signatures.' });
  }
};

const documentationDeprecation: Check = {
  version: '1.0.0',
  run({ project }) {
    const analysis = analyze(project);
    const violations: CheckFinding[] = analysis.comments
      .filter(comment => comment.docComment.deprecatedBlock && !plainText(comment.docComment.deprecatedBlock.content).trim())
      .map(comment => ({ kind: 'violation', message: '@deprecated gives no alternative or reason.', location: at(comment),
        evidence: [{ type: 'source', description: 'The @deprecated block has no text.' }] }));
    return verification({ ...sourceScope(analysis), violations, passEvidence: 'Checked @deprecated tags in ' + analysis.comments.length + ' documentation comments.' });
  }
};

const FILLER = new Set(['a', 'an', 'the', 'this', 'that', 'of', 'for', 'to', 'in', 'on', 'by', 'with', 'and', 'or', 'is', 'are', 'be',
  'get', 'gets', 'set', 'sets', 'return', 'returns', 'create', 'creates', 'new', 'function', 'method', 'class', 'interface', 'type',
  'property', 'value', 'given', 'specified', 'instance', 'object', 'constructor', 'getter', 'setter', 'enum', 'constant', 'variable',
  'it', 'its', 'which', 'current']);
const words = (text: string): string[] => text.replace(/([a-z0-9])([A-Z])/g, '$1 $2').toLowerCase().match(/[a-z0-9]+/g) ?? [];
const stem = (word: string): string => word.length > 3 && word.endsWith('s') ? word.slice(0, -1) : word;

/** Heuristic results never confirm violations; verification is semantic. */
function discovery(analysis: ProjectAnalysis, candidates: CheckFinding[], description: string): CheckOutcome {
  const scope = sourceScope(analysis);
  const limitations: Limitation[] = [...(scope.limitations ?? []), { code: 'SEMANTIC_REVIEW_REQUIRED', message: 'Candidate discovery does not establish compliance; semantic verification is required.' }];
  if (scope.excluded) limitations.push({ code: 'EXCLUSION_REASON', message: scope.exclusionReason! });
  return {
    status: 'REVIEW_REQUIRED', findings: candidates, evidence: [{ type: 'execution', description }],
    coverage: { status: 'complete', unit: scope.unit, discovered: scope.discovered, evaluated: scope.evaluated, excluded: scope.excluded },
    limitations
  };
}

const documentationRedundancy: Check = {
  version: '1.0.0',
  run({ project }) {
    const analysis = analyze(project);
    const candidates: CheckFinding[] = [];
    for (const comment of analysis.comments) {
      if (!comment.declaration) continue;
      const name = declarationName(comment.declaration, comment.sourceFile);
      const summary = words(plainText(comment.docComment.summarySection));
      if (!name || !summary.length || summary.length > 12) continue;
      const known = new Set(words(name).map(stem));
      if (summary.every(word => FILLER.has(word) || known.has(stem(word)))) {
        candidates.push({ kind: 'candidate', message: 'The summary of ' + name + ' may only restate its name.', location: at(comment),
          evidence: [{ type: 'source', description: 'Every summary word is part of the name "' + name + '" or a common filler word.' }] });
      }
    }
    return discovery(analysis, candidates, 'Compared ' + analysis.comments.filter(c => c.declaration).length + ' documentation summaries with their declaration names.');
  }
};

const documentationContracts: Check = {
  version: '1.0.0',
  run({ project }) {
    const analysis = analyze(project);
    const candidates: CheckFinding[] = analysis.exportedFunctions
      .filter(fn => fn.throws && !fn.comment?.docComment.customBlocks.some(block => block.blockTag.tagNameWithUpperCase === '@THROWS'))
      .map(fn => ({ kind: 'candidate', message: fn.name + ' throws but does not document @throws.', location: { file: fn.file, line: fn.line },
        evidence: [{ type: 'source', description: 'The exported function body contains a throw statement and its documentation has no @throws block.' }] }));
    return discovery(analysis, candidates, 'Inspected ' + analysis.exportedFunctions.length + ' exported functions and public methods for undocumented thrown errors.');
  }
};

/** Per-configuration verification shared by compiler and module checks. */
function configurationCheck(describe: string, problem: (config: TsconfigInfo) => string | undefined): Check {
  return {
    version: '1.0.0',
    run({ project }) {
      const analysis = analyze(project);
      const unresolved = analysis.tsconfigs.filter(config => config.errors.length).map(config => config.path + ': ' + config.errors[0]);
      const evaluated = analysis.tsconfigs.filter(config => !config.errors.length);
      const violations: CheckFinding[] = [];
      if (!analysis.tsconfigs.length) {
        violations.push({ kind: 'violation', message: 'No tsconfig.json was found outside tests.', location: { file: '.' },
          evidence: [{ type: 'configuration', description: 'The project has TypeScript sources but no tsconfig.json to configure them.' }] });
      }
      for (const config of evaluated) {
        const message = problem(config);
        if (message) violations.push({ kind: 'violation', message: message.charAt(0).toUpperCase() + message.slice(1), location: { file: config.path },
          evidence: [{ type: 'configuration', description: 'Effective compilerOptions after extends: ' + message }] });
      }
      const excluded = analysis.excludedTsconfigs.length;
      return verification({
        unit: 'configuration', discovered: analysis.tsconfigs.length + excluded, evaluated: evaluated.length, excluded,
        exclusionReason: 'Excluded by the standard scope: ' + excluded + ' test configurations.',
        unresolved, violations, passEvidence: describe + ' in ' + evaluated.length + ' tsconfig.json files.'
      });
    }
  };
}

const requireFlag = (option: keyof ts.CompilerOptions, label = String(option)) =>
  (config: TsconfigInfo): string | undefined => config.options[option] === true ? undefined : label + ' is not enabled.';

const BUNDLER_CONFIG = /^(?:vite|webpack|rollup|rolldown|esbuild|rspack|next|nuxt|astro|svelte|remix|parcel)\.config\.[cm]?[jt]s$|^\.parcelrc$/;

function bundled(project: ProjectSnapshot, config: TsconfigInfo): boolean {
  const directory = dirname(config.path);
  return project.files.some(file => dirname(file) === directory && BUNDLER_CONFIG.test(file.slice(file.lastIndexOf('/') + 1)));
}

/** `Node16`, `Node18`, `Node20` and `NodeNext` module kinds, by their enum names. */
const isNodeModule = (module: ts.ModuleKind | undefined): boolean => module !== undefined && /^Node(?:\d+|Next)$/.test(ts.ModuleKind[module] ?? '');

/** Effective moduleResolution, following TypeScript's documented defaults for Node and Preserve modules. */
function effectiveResolution(options: ts.CompilerOptions): ts.ModuleResolutionKind | undefined {
  if (options.moduleResolution !== undefined) return options.moduleResolution;
  if (options.module === ts.ModuleKind.Node16) return ts.ModuleResolutionKind.Node16;
  if (isNodeModule(options.module)) return ts.ModuleResolutionKind.NodeNext;
  if (options.module === ts.ModuleKind.Preserve) return ts.ModuleResolutionKind.Bundler;
  return undefined;
}

function resolutionCheck(project: ProjectSnapshot): (config: TsconfigInfo) => string | undefined {
  return config => {
    const resolution = effectiveResolution(config.options);
    if (bundled(project, config)) {
      return resolution === ts.ModuleResolutionKind.Bundler ? undefined : 'a bundler configuration is present, but moduleResolution is not Bundler.';
    }
    const nodeResolution = resolution === ts.ModuleResolutionKind.Node16 || resolution === ts.ModuleResolutionKind.NodeNext;
    return isNodeModule(config.options.module) && nodeResolution ? undefined : 'code run by Node.js should use module and moduleResolution NodeNext or Node16.';
  };
}

interface Manifest { scripts?: Record<string, unknown>; dependencies?: Record<string, unknown>; devDependencies?: Record<string, unknown> }
const ESLINT_CONFIG = /^eslint\.config\.[cm]?[jt]s$/;

function lintInputs(project: ProjectSnapshot): { manifest?: Manifest; manifestError?: string; configPath?: string; config?: string; legacy?: string } {
  const configPath = project.files.find(file => ESLINT_CONFIG.test(file));
  const legacy = project.files.find(file => /^\.eslintrc(?:\.[a-z]+)?$/.test(file));
  let manifest: Manifest | undefined;
  let manifestError: string | undefined;
  const text = project.read('package.json');
  if (text !== undefined) {
    try { manifest = JSON.parse(text) as Manifest; } catch (error) { manifestError = error instanceof Error ? error.message : String(error); }
  }
  return {
    ...(manifest ? { manifest } : {}), ...(manifestError ? { manifestError } : {}),
    ...(configPath ? { configPath, config: project.read(configPath) ?? '' } : {}), ...(legacy ? { legacy } : {})
  };
}

/** Single-unit linting results; static reading may be inconclusive, which requires review. */
function lintOutcome(description: string, violation: string | undefined, inconclusive?: string, file = 'package.json'): CheckOutcome {
  if (violation) {
    return { status: 'FAIL', evidence: [{ type: 'configuration', description }], coverage: { status: 'complete', unit: 'configuration', discovered: 1, evaluated: 1, excluded: 0 },
      findings: [{ kind: 'violation', message: violation, location: { file }, evidence: [{ type: 'configuration', description: violation }] }] };
  }
  if (inconclusive) {
    return { status: 'REVIEW_REQUIRED', findings: [], evidence: [{ type: 'configuration', description }], coverage: { status: 'unknown' },
      limitations: [{ code: 'STATIC_ANALYSIS_INCONCLUSIVE', message: inconclusive }] };
  }
  return { status: 'PASS', findings: [], evidence: [{ type: 'configuration', description }], coverage: { status: 'complete', unit: 'configuration', discovered: 1, evaluated: 1, excluded: 0 } };
}

const hasDependency = (manifest: Manifest | undefined, names: string[]): boolean =>
  names.some(name => Object.hasOwn(manifest?.dependencies ?? {}, name) || Object.hasOwn(manifest?.devDependencies ?? {}, name));
const lintScript = (manifest: Manifest | undefined): string | undefined => typeof manifest?.scripts?.lint === 'string' ? manifest.scripts.lint : undefined;

const typescriptEslint: Check = {
  version: '1.0.0',
  run({ project }) {
    const inputs = lintInputs(project);
    if (!inputs.config) {
      return lintOutcome('Looked for eslint.config.* at the project root.', inputs.legacy
        ? 'Only a legacy ' + inputs.legacy + ' configuration exists; use an eslint.config.* flat configuration.'
        : 'No eslint.config.* flat configuration exists at the project root.', undefined, inputs.legacy ?? '.');
    }
    if (!hasDependency(inputs.manifest, ['typescript-eslint', '@typescript-eslint/eslint-plugin'])) {
      return lintOutcome('Read the dependencies of package.json.', 'package.json does not depend on typescript-eslint.');
    }
    const usesShared = /\b(?:tseslint|typescript-eslint|tsEslint|tsPlugin)\b/.test(inputs.config)
      && /configs\s*\.\s*(?:recommended|strict|stylistic|all|base|eslintRecommended)(?:TypeChecked)?(?:Only)?\b|configs\s*\[\s*['"](?:recommended|strict|stylistic|all)/.test(inputs.config);
    return lintOutcome('Read ' + inputs.configPath + ' as text without executing it.', undefined,
      usesShared ? undefined : inputs.configPath + ' does not visibly extend a typescript-eslint configuration; review it manually.', inputs.configPath);
  }
};

const tsdocRule: Check = {
  version: '1.0.0',
  run({ project }) {
    const inputs = lintInputs(project);
    if (!inputs.config) return lintOutcome('Looked for eslint.config.* at the project root.', 'No eslint.config.* configuration exists to enable tsdoc/syntax.', undefined, '.');
    const enabled = /['"]tsdoc\/syntax['"]\s*:\s*(?:['"]error['"]|2|\[\s*(?:['"]error['"]|2))/.test(inputs.config);
    return lintOutcome('Read ' + inputs.configPath + ' as text without executing it.', enabled ? undefined : "The 'tsdoc/syntax' rule is not set to 'error'.", undefined, inputs.configPath);
  }
};

const maxWarnings: Check = {
  version: '1.0.0',
  run({ project }) {
    const inputs = lintInputs(project);
    const script = lintScript(inputs.manifest);
    if (script === undefined) return lintOutcome('Read the scripts of package.json.', 'No lint script exists, so warnings cannot fail it.');
    if (/--max-warnings(?:=|\s+)0\b/.test(script)) return lintOutcome('The lint script passes --max-warnings 0.', undefined);
    if (/\beslint\b/.test(script)) return lintOutcome('Read the lint script.', 'The lint script runs ESLint without --max-warnings 0.');
    return lintOutcome('Read the lint script.', undefined, 'The lint script delegates to another command (' + script + '); verify that it fails on warnings.');
  }
};

const lintScriptCheck: Check = {
  version: '1.0.0',
  run({ project }) {
    const inputs = lintInputs(project);
    if (inputs.manifestError) return lintOutcome('Read package.json.', undefined, 'package.json could not be parsed: ' + inputs.manifestError);
    return lintOutcome('Read the scripts of package.json.', lintScript(inputs.manifest) === undefined ? 'package.json has no lint script.' : undefined);
  }
};

export const checks: Record<string, Check> = {
  'typescript.documentation.syntax': documentationSyntax,
  'typescript.documentation.parameters': documentationParameters,
  'typescript.documentation.deprecation': documentationDeprecation,
  'typescript.documentation.redundancy': documentationRedundancy,
  'typescript.documentation.contracts': documentationContracts,
  'typescript.compiler.strict': configurationCheck('Verified strict', requireFlag('strict')),
  'typescript.compiler.unchecked-indexed-access': configurationCheck('Verified noUncheckedIndexedAccess', requireFlag('noUncheckedIndexedAccess')),
  'typescript.compiler.exact-optional-property-types': configurationCheck('Verified exactOptionalPropertyTypes', requireFlag('exactOptionalPropertyTypes')),
  'typescript.compiler.safety-flags': configurationCheck('Verified noImplicitOverride, noFallthroughCasesInSwitch and noImplicitReturns', config => {
    const missing = (['noImplicitOverride', 'noFallthroughCasesInSwitch', 'noImplicitReturns'] as const).filter(flag => config.options[flag] !== true);
    return missing.length ? missing.join(', ') + ' not enabled.' : undefined;
  }),
  'typescript.modules.verbatim-module-syntax': configurationCheck('Verified verbatimModuleSyntax', requireFlag('verbatimModuleSyntax')),
  'typescript.modules.isolated-modules': configurationCheck('Verified isolatedModules or verbatimModuleSyntax', config =>
    config.options.isolatedModules === true || config.options.verbatimModuleSyntax === true ? undefined : 'isolatedModules is not enabled.'),
  'typescript.linting.typescript-eslint': typescriptEslint,
  'typescript.linting.tsdoc-rule': tsdocRule,
  'typescript.linting.max-warnings': maxWarnings,
  'typescript.linting.lint-script': lintScriptCheck
};

/** Module resolution depends on the project files around each configuration. */
checks['typescript.modules.resolution'] = {
  version: '1.0.0',
  run(context: CheckContext) {
    return configurationCheck('Verified module resolution against the runtime', resolutionCheck(context.project)).run(context);
  }
};

export const hasTypeScript: Condition = project => analyze(project).hasTypeScript
  ? { applicability: 'applicable', evidence: [] }
  : { applicability: 'not_applicable', evidence: [{ type: 'configuration', description: 'No tsconfig.json and no TypeScript source files were found.' }] };
