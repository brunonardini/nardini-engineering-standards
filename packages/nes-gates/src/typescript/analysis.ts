import { dirname, join, relative, resolve, sep } from 'node:path';
import ts from 'typescript';
import tsdoc from '@microsoft/tsdoc';
import type { DocComment, DocNode, ParserMessage } from '@microsoft/tsdoc';
import tsdocConfig from '@microsoft/tsdoc-config';
import type { ProjectSnapshot } from '@nardini/nes-core';

const { DocCodeSpan, DocNodeKind, DocPlainText, TSDocConfiguration, TSDocParser, TextRange } = tsdoc;
const { TSDocConfigFile } = tsdocConfig;

const SOURCE = /\.(?:ts|tsx|mts|cts)$/;
const DECLARATION = /\.d\.(?:[cm]?ts|[^/.]+\.ts)$/;
const TEST_DIRECTORY = /(?:^|\/)(?:test|tests|__tests__|__mocks__)\//;
const TEST_FILE = /\.(?:test|spec)\.[cm]?tsx?$/;
const GENERATED = /@generated|do not edit/i;

export type ExclusionReason = 'declaration' | 'test' | 'generated' | 'build-output';
export const EXCLUSION_LABELS: Record<ExclusionReason, string> = {
  'declaration': 'declaration files',
  'test': 'tests',
  'generated': 'generated files',
  'build-output': 'build outputs'
};

export interface TsconfigInfo {
  path: string;
  options: ts.CompilerOptions;
  /** Problems that prevented resolving the effective options, such as a missing `extends` target. */
  errors: string[];
}

export interface DocCommentInfo {
  file: string;
  line: number;
  column: number;
  messages: readonly ParserMessage[];
  docComment: DocComment;
  /** The declaration this comment documents, when it directly precedes one. */
  declaration?: ts.Node;
  sourceFile: ts.SourceFile;
}

export interface FunctionInfo {
  file: string;
  name: string;
  line: number;
  throws: boolean;
  comment?: DocCommentInfo;
}

export interface ProjectAnalysis {
  hasTypeScript: boolean;
  tsconfigs: TsconfigInfo[];
  excludedTsconfigs: string[];
  /** Every TypeScript source file found, including excluded ones. */
  discoveredSources: number;
  sources: string[];
  excludedSources: Map<ExclusionReason, string[]>;
  tsdocConfigError?: string;
  comments: DocCommentInfo[];
  exportedFunctions: FunctionInfo[];
}

const cache = new WeakMap<ProjectSnapshot, ProjectAnalysis>();

/** Analyze the project once and share the result across checks of the same run. */
export function analyze(project: ProjectSnapshot): ProjectAnalysis {
  let analysis = cache.get(project);
  if (!analysis) {
    analysis = build(project);
    cache.set(project, analysis);
  }
  return analysis;
}

function isTest(path: string): boolean {
  return TEST_DIRECTORY.test(path) || TEST_FILE.test(path);
}

function build(project: ProjectSnapshot): ProjectAnalysis {
  const configPaths = project.files.filter(path => path === 'tsconfig.json' || path.endsWith('/tsconfig.json'));
  const tsconfigs = configPaths.filter(path => !isTest(path)).map(path => readTsconfig(project, path));
  const outputs = tsconfigs.flatMap(config => config.options.outDir ? [relative(project.root, config.options.outDir).split(sep).join('/')] : [])
    .filter(path => path && !path.startsWith('..'));
  const sourceFiles = project.files.filter(path => SOURCE.test(path));
  const excludedSources = new Map<ExclusionReason, string[]>();
  const sources: string[] = [];
  for (const path of sourceFiles) {
    const reason: ExclusionReason | undefined = DECLARATION.test(path) ? 'declaration'
      : outputs.some(output => path.startsWith(output + '/')) ? 'build-output'
      : isTest(path) ? 'test'
      : GENERATED.test((project.read(path) ?? '').split('\n', 5).join('\n')) ? 'generated'
      : undefined;
    if (reason) excludedSources.set(reason, [...(excludedSources.get(reason) ?? []), path]);
    else sources.push(path);
  }
  const { parser, error } = createParser(project);
  const comments: DocCommentInfo[] = [];
  const exportedFunctions: FunctionInfo[] = [];
  for (const path of sources) collectDocumentation(path, project.read(path) ?? '', parser, comments, exportedFunctions);
  return {
    hasTypeScript: sourceFiles.length > 0 || configPaths.length > 0,
    tsconfigs, excludedTsconfigs: configPaths.filter(isTest),
    discoveredSources: sourceFiles.length, sources, excludedSources,
    ...(error ? { tsdocConfigError: error } : {}),
    comments, exportedFunctions
  };
}

/**
 * Resolve a configuration's effective options, following `extends`.
 *
 * @remarks
 * Files are read as JSON data and only inside the project root, so an
 * `extends` path cannot make the gate read elsewhere. Source file expansion
 * is disabled because only compiler options are needed.
 */
function readTsconfig(project: ProjectSnapshot, path: string): TsconfigInfo {
  const root = resolve(project.root);
  const inside = (file: string): boolean => {
    const absolute = resolve(file);
    return absolute === root || absolute.startsWith(root + sep);
  };
  const readFile = (file: string): string | undefined => inside(file) ? ts.sys.readFile(file) : undefined;
  const host: ts.ParseConfigHost = {
    useCaseSensitiveFileNames: ts.sys.useCaseSensitiveFileNames,
    readDirectory: () => [],
    fileExists: file => inside(file) && ts.sys.fileExists(file),
    readFile
  };
  const absolute = join(root, path);
  const read = ts.readConfigFile(absolute, readFile);
  if (read.error) return { path, options: {}, errors: [ts.flattenDiagnosticMessageText(read.error.messageText, '\n')] };
  const parsed = ts.parseJsonConfigFileContent(read.config, host, dirname(absolute), undefined, absolute);
  // 18003 reports that no inputs were found, which is expected without file expansion.
  const errors = parsed.errors.filter(error => error.code !== 18003).map(error => ts.flattenDiagnosticMessageText(error.messageText, '\n'));
  return { path, options: parsed.options, errors };
}

function createParser(project: ProjectSnapshot): { parser: InstanceType<typeof TSDocParser>; error?: string } {
  const configuration = new TSDocConfiguration();
  if (!project.has('tsdoc.json')) return { parser: new TSDocParser(configuration) };
  const file = TSDocConfigFile.loadFile(join(project.root, 'tsdoc.json'));
  if (file.hasErrors) return { parser: new TSDocParser(configuration), error: file.getErrorSummary() };
  file.configureParser(configuration);
  return { parser: new TSDocParser(configuration) };
}

function isDocumentable(node: ts.Node): boolean {
  return ts.isFunctionDeclaration(node) || ts.isClassDeclaration(node) || ts.isInterfaceDeclaration(node)
    || ts.isTypeAliasDeclaration(node) || ts.isEnumDeclaration(node) || ts.isEnumMember(node) || ts.isModuleDeclaration(node)
    || ts.isVariableStatement(node) || ts.isMethodDeclaration(node) || ts.isMethodSignature(node) || ts.isPropertyDeclaration(node)
    || ts.isPropertySignature(node) || ts.isConstructorDeclaration(node) || ts.isGetAccessorDeclaration(node)
    || ts.isSetAccessorDeclaration(node) || ts.isCallSignatureDeclaration(node) || ts.isConstructSignatureDeclaration(node)
    || ts.isIndexSignatureDeclaration(node);
}

function scriptKind(path: string): ts.ScriptKind {
  return path.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
}

function collectDocumentation(path: string, text: string, parser: InstanceType<typeof TSDocParser>, comments: DocCommentInfo[], functions: FunctionInfo[]): void {
  const sourceFile = ts.createSourceFile(path, text, ts.ScriptTarget.Latest, true, scriptKind(path));
  const byPosition = new Map<number, DocCommentInfo>();
  const visit = (node: ts.Node): void => {
    const ranges = (ts.getLeadingCommentRanges(text, node.pos) ?? [])
      .filter(range => range.kind === ts.SyntaxKind.MultiLineCommentTrivia && text.startsWith('/**', range.pos) && !text.startsWith('/**/', range.pos));
    for (const [index, range] of ranges.entries()) {
      let info = byPosition.get(range.pos);
      if (!info) {
        const context = parser.parseRange(TextRange.fromStringRange(text, range.pos, range.end));
        const { line, character } = sourceFile.getLineAndCharacterOfPosition(range.pos);
        info = { file: path, line: line + 1, column: character + 1, messages: context.log.messages, docComment: context.docComment, sourceFile };
        byPosition.set(range.pos, info);
        comments.push(info);
      }
      // Only the comment closest to a declaration documents it.
      if (index === ranges.length - 1 && !info.declaration && isDocumentable(node)) info.declaration = node;
    }
    const fn = exportedFunction(node, sourceFile);
    if (fn) {
      const comment = [...byPosition.values()].find(c => c.declaration === node);
      functions.push({ ...fn, file: path, ...(comment ? { comment } : {}) });
    }
    ts.forEachChild(node, visit);
  };
  visit(sourceFile);
}

function isExported(node: ts.Node): boolean {
  return ts.canHaveModifiers(node) && (ts.getCombinedModifierFlags(node as ts.Declaration) & ts.ModifierFlags.Export) !== 0;
}

/** Exported functions and public methods of exported classes, with whether their own body throws. */
function exportedFunction(node: ts.Node, sourceFile: ts.SourceFile): Omit<FunctionInfo, 'file' | 'comment'> | undefined {
  let body: ts.Node | undefined;
  let name: string | undefined;
  if (ts.isFunctionDeclaration(node) && isExported(node)) { body = node.body; name = node.name?.text ?? 'default'; }
  else if (ts.isVariableStatement(node) && isExported(node) && node.declarationList.declarations.length === 1) {
    const declaration = node.declarationList.declarations[0]!;
    if (declaration.initializer && (ts.isArrowFunction(declaration.initializer) || ts.isFunctionExpression(declaration.initializer))) {
      body = declaration.initializer.body; name = declaration.name.getText(sourceFile);
    }
  } else if (ts.isMethodDeclaration(node) && ts.isClassDeclaration(node.parent) && isExported(node.parent)
    && !(ts.getCombinedModifierFlags(node) & (ts.ModifierFlags.Private | ts.ModifierFlags.Protected)) && !ts.isPrivateIdentifier(node.name)) {
    body = node.body; name = (node.parent.name?.text ?? 'default') + '.' + node.name.getText(sourceFile);
  }
  if (!body || !name) return undefined;
  const { line } = sourceFile.getLineAndCharacterOfPosition(node.getStart(sourceFile));
  return { name, line: line + 1, throws: containsThrow(body) };
}

function containsThrow(node: ts.Node): boolean {
  let found = false;
  const visit = (child: ts.Node): void => {
    if (found || ts.isFunctionLike(child) || ts.isClassLike(child)) return;
    if (ts.isThrowStatement(child)) { found = true; return; }
    // Errors thrown inside a try block with a catch clause are handled locally.
    if (ts.isTryStatement(child) && child.catchClause) {
      visit(child.catchClause);
      if (child.finallyBlock) visit(child.finallyBlock);
      return;
    }
    ts.forEachChild(child, visit);
  };
  ts.forEachChild(node, visit);
  return found;
}

/** Plain text of a TSDoc node, for heuristics that compare words. */
export function plainText(node: DocNode): string {
  if (node instanceof DocPlainText) return node.text;
  if (node instanceof DocCodeSpan) return node.code;
  if (node.kind === DocNodeKind.SoftBreak) return ' ';
  return node.getChildNodes().map(plainText).join('');
}

export interface SignatureInfo {
  parameters?: string[];
  /** True when a parameter has no name (destructuring), so `@param` names cannot be matched. */
  destructured: boolean;
  typeParameters?: string[];
}

/** Parameter and type parameter names of a documented declaration, when it can have them. */
export function signature(node: ts.Node): SignatureInfo {
  let target: ts.Node = node;
  if (ts.isVariableStatement(node) && node.declarationList.declarations.length === 1) {
    const initializer = node.declarationList.declarations[0]!.initializer;
    if (initializer && (ts.isArrowFunction(initializer) || ts.isFunctionExpression(initializer))) target = initializer;
  } else if (ts.isPropertyDeclaration(node) && node.initializer && (ts.isArrowFunction(node.initializer) || ts.isFunctionExpression(node.initializer))) {
    target = node.initializer;
  } else if (ts.isPropertySignature(node) && node.type && ts.isFunctionTypeNode(node.type)) {
    target = node.type;
  }
  const typeParameters = (t: ts.Node): string[] | undefined =>
    ts.isFunctionLike(t) || ts.isClassDeclaration(t) || ts.isInterfaceDeclaration(t) || ts.isTypeAliasDeclaration(t)
      ? (t.typeParameters ?? []).map(p => p.name.text) : undefined;
  if (ts.isFunctionLike(target)) {
    const names = target.parameters.flatMap(p => ts.isIdentifier(p.name) ? [p.name.text] : []);
    const types = typeParameters(target);
    return { parameters: names, destructured: names.length !== target.parameters.length, ...(types ? { typeParameters: types } : {}) };
  }
  const types = typeParameters(target);
  return { destructured: false, ...(types ? { typeParameters: types } : {}) };
}

/** Name of a documented declaration, for comparing it with its summary. */
export function declarationName(node: ts.Node, sourceFile: ts.SourceFile): string | undefined {
  if (ts.isVariableStatement(node)) return node.declarationList.declarations[0]?.name.getText(sourceFile);
  if (ts.isConstructorDeclaration(node)) return 'constructor';
  const name = ts.getNameOfDeclaration(node as ts.Declaration);
  return name ? name.getText(sourceFile) : undefined;
}
