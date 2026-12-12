#!/usr/bin/env node
import { readFile, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { isAbsolute, relative, resolve, sep } from 'node:path';
import {
  applyPlan, readAdoptionPlan, createInstallPlan, createPlan, engineVersion, findRequirements, inspectPlanDocument, loadRegistry, parseContractJson, preparePlan, resolveDomain, runDoctor, scanProject, UsageError, validateReport, writePlanDocument
} from '@nardini/nes-core';
import type { ApplyPreview, DiagnosticReport, GatePack } from '@nardini/nes-core';
import { typescriptGates } from '@nardini/nes-gates/typescript';
import { Command, CommanderError, Option } from 'commander';
import pc from 'picocolors';
import { checkbox, confirm, input, select } from '@inquirer/prompts';
import { renderApplication, renderApplicationResult, renderApplyCommand, renderPlan, renderPlanningStatus, renderRequirement, renderText } from './render.js';

// Frame each populated CLI stream once, leaving explicitly written documents untouched.
const outputStreams = new Map<NodeJS.WriteStream, string>();
function beginOutput(stream: NodeJS.WriteStream = process.stdout): void {
  if (outputStreams.has(stream)) return;
  stream.write('\n');
  outputStreams.set(stream, '\n');
}
function writeOutput(text: string, stream: NodeJS.WriteStream = process.stdout): void {
  if (!text) return;
  const content = outputStreams.has(stream) ? text : text.replace(/^\n+/, '');
  beginOutput(stream);
  stream.write(content);
  outputStreams.set(stream, ((outputStreams.get(stream) ?? '') + content).slice(-2));
}

// Keep redirected output free of ANSI codes, even when FORCE_COLOR is inherited.
const useColor = !Object.hasOwn(process.env, 'NO_COLOR') && pc.isColorSupported;
const outputColors = pc.createColors(useColor && Boolean(process.stdout.isTTY));
const errorColors = pc.createColors(useColor && Boolean(process.stderr.isTTY));
const versionOutput = `NES engine ${outputColors.cyan(engineVersion)}\nRegistry: not resolved`;
/** EX_USAGE from sysexits: distinct from operational failure (1), non-compliance (2) and undetermined (3). */
const USAGE_ERROR = 64;
/** Trusted checks compiled into this CLI, by canonical domain ID; Registry content never supplies code. */
const GATES: Readonly<Record<string, GatePack>> = { typescript: typescriptGates };
const NO_GATES: GatePack = { checks: {}, conditions: {} };

const program = new Command()
  .name('nes')
  .description('Nardini Engineering Standards (NES) — Engineering excellence, by design.')
  .version(versionOutput, '--version', 'report engine version and unresolved Registry')
  .allowExcessArguments(false)
  .showHelpAfterError()
  .configureOutput({
    writeOut: text => writeOutput(text),
    writeErr: text => writeOutput(text, process.stderr),
    outputError: (message, write) => write(errorColors.red(message))
  })
  .addHelpText('after', '\nRegistry content is read from --registry <path> until Registry downloads are implemented.\nPlanned: report render.')
  .exitOverride();

program.command('version')
  .description('report engine version and unresolved Registry')
  .allowExcessArguments(false)
  .action(() => writeOutput(versionOutput + '\n'));

const registryOption = () => new Option('--registry <path>', 'Registry directory containing manifest.json and artifacts/').makeOptionMandatory();
const formatOption = () => new Option('--format <format>', 'output format').choices(['text', 'json']).default('text');
const collect = (value: string, previous: string[] = []): string[] => [...previous, value];

interface AssessOptions { registry: string; category?: string[]; format: 'text' | 'json'; output?: string; check?: boolean }

/** Diagnose the current directory; the only file ever written is the explicit --output path. */
async function assess(domainName: string, options: AssessOptions): Promise<DiagnosticReport> {
  const registry = await loadRegistry(resolve(options.registry));
  const domain = resolveDomain(registry, domainName);
  const project = await scanProject(process.cwd());
  const report = await runDoctor({
    project, domain, gates: GATES[domain.id] ?? NO_GATES, engineVersion, ...(options.category ? { categories: options.category } : {})
  });
  const output = options.format === 'json' ? JSON.stringify(report, null, 2) + '\n' : renderText(report, domain.requirements, options.output ? pc.createColors(false) : outputColors);
  if (options.output) await writeFile(resolve(options.output), output);
  else writeOutput(output);
  return report;
}

const assessCommand = (name: string, description: string) => program.command(name)
  .description(description)
  .argument('<domain>', 'domain ID or alias, for example typescript or ts')
  .addOption(registryOption())
  .option('--category <category>', 'assess only this requirement category (repeatable)', collect)
  .addOption(formatOption())
  .option('--output <path>', 'write the report to this file instead of stdout')
  .allowExcessArguments(false);

assessCommand('doctor', 'diagnose the current project; exits 0 when the diagnosis completes, even with violations')
  .option('--check', 'enforce mandatory requirements: exit 2 when non-compliant and 3 when undetermined')
  .action(async (domain: string, options: AssessOptions) => {
    const report = await assess(domain, options);
    process.exitCode = options.check ? report.summary.compliance === 'non_compliant' ? 2 : report.summary.compliance === 'undetermined' ? 3 : 0 : 0;
  });

program.command('plan')
  .description('choose TypeScript adoption changes and write a reviewable plan; never applies changes')
  .argument('<domain>', 'domain ID or alias')
  .addOption(registryOption())
  .option('--category <category>', 'plan only this requirement category (repeatable)', collect)
  .option('--include <choice>', 'select a choice ID (repeatable); none selects an empty plan', collect)
  .option('--all', 'select all available choices explicitly')
  .option('--list', 'list available choices without writing a plan')
  .addOption(new Option('--scope <scope>', 'agent artifact installation scope').choices(['user', 'project']))
  .option('--directory <path>', 'plan directory; defaults to .nes/ without a terminal')
  .option('--output <path>', 'exact plan file path; skips the directory question; never overwrites')
  .option('--add-to-gitignore', 'explicitly approve adding /.nes/ to the project .gitignore when needed')
  .allowExcessArguments(false)
  .action(async (domainName: string, options: { registry: string; category?: string[]; include?: string[]; all?: boolean; list?: boolean; scope?: 'user' | 'project'; output?: string; directory?: string; addToGitignore?: boolean }) => {
    if (options.all && options.include) throw new UsageError('--all and --include cannot be combined.');
    if (options.include?.includes('none') && options.include.length !== 1) throw new UsageError('--include none cannot be combined with other choices.');
    if (options.output && options.directory) throw new UsageError('--output and --directory cannot be combined.');
    if (options.list && options.addToGitignore) throw new UsageError('--list cannot be combined with --add-to-gitignore.');
    const registry = await loadRegistry(resolve(options.registry));
    const domain = resolveDomain(registry, domainName);
    const project = await scanProject(process.cwd());
    const context = { registry, domain, project, gates: GATES[domain.id] ?? NO_GATES, engineVersion, ...(options.category ? { categories: options.category } : {}) };
    const interactive = Boolean(process.stdin.isTTY && process.stdout.isTTY);
    let destination: string | undefined;
    const chooseDestination = async (): Promise<string> => {
      if (!destination) {
        if (interactive && !options.output && !options.directory) beginOutput();
        const directory = options.directory ?? (interactive && !options.output ? await input({ message: 'Directory for the temporary plan', default: '.nes/' }) : '.nes/');
        if (!directory.trim()) throw new UsageError('The plan directory must not be empty.');
        destination = resolve(options.output ?? resolve(directory, 'nes-' + domain.id + '-plan.json'));
      }
      await inspectPlanDocument(project.root, destination);
      return destination;
    };
    let scope = options.scope ?? 'user';
    let prepared = await preparePlan({ ...context, home: homedir(), hostScope: scope });
    if (interactive && !options.list && !options.scope && !options.include && !options.all) {
      const projectPrepared = await preparePlan({ ...context, home: homedir(), hostScope: 'project' });
      const hasArtifactAction = [...prepared.choices, ...projectPrepared.choices].some(choice => choice.id.startsWith('skill:') || choice.id.startsWith('rule:'));
      if (hasArtifactAction) {
        await chooseDestination();
        beginOutput();
        scope = await select({ message: 'Agent artifact scope for available actions', choices: [{ name: 'User (recommended)', value: 'user' as const }, { name: 'Project', value: 'project' as const }] });
        if (scope === 'project') prepared = projectPrepared;
      }
    }
    if (options.list) { writeOutput(JSON.stringify(prepared.choices, null, 2) + '\n'); return; }
    const unavailable = options.include?.filter(id => id !== 'none' && !prepared.choices.some(choice => choice.id === id)) ?? [];
    if (unavailable.length) throw new UsageError('Unknown or unavailable actionable plan choice: ' + unavailable.join(', ') + '. Use --list to discover available actions.');
    if (!prepared.choices.length) {
      writeOutput(renderPlanningStatus(prepared.report, outputColors));
      writeOutput('No actionable items available. No plan was written.\n'); return;
    }
    await chooseDestination();
    if (!interactive && !options.all && !options.include) throw new UsageError('Without a terminal, select --include <choice> or --all. Use --list to discover choices.');
    writeOutput(renderPlanningStatus(prepared.report, outputColors));
    if (interactive && !options.all && !options.include) beginOutput();
    const selections = options.all ? prepared.choices.map(choice => choice.id) : options.include
      ? options.include.filter(id => id !== 'none')
      : await checkbox({ message: 'Select changes to include. Unselected requirements remain pending.', choices: prepared.choices.map(choice => ({ name: choice.title, value: choice.id })) });
    const plan = await createPlan({ ...context, selections, hostScope: scope, home: homedir() }, prepared);
    if (!plan.project.changes.length && !plan.artifacts.some(artifact => artifact.plan.changes.length) && !options.output) {
      writeOutput('No changes selected. No plan was written.\n'); return;
    }
    const outputPath = await chooseDestination();
    const inspected = await inspectPlanDocument(project.root, outputPath);
    let addToGitignore = options.addToGitignore ?? false;
    if (inspected.usesNesDirectory && !inspected.ignored && interactive && !options.addToGitignore) {
      addToGitignore = await confirm({ message: 'The project .nes/ directory is not ignored. Add /.nes/ to .gitignore?', default: false });
    }
    const saved = await writePlanDocument(plan, { project: project.root, home: homedir(), destination: outputPath, addToGitignore });
    writeOutput(renderPlan(plan, saved.destination, { project: project.root, user: homedir() }, outputColors));
    if (saved.gitignoreUpdated) writeOutput(outputColors.yellow('Updated .gitignore. Commit that change before applying without --force.') + '\n\n');
    else if (inspected.usesNesDirectory && !saved.ignored) writeOutput(outputColors.yellow('The plan directory is not ignored. Use --add-to-gitignore or choose a directory outside the project; apply may require --force.') + '\n\n');
    const relativePath = relative(project.root, saved.destination);
    const commandPath = options.output ?? (isAbsolute(relativePath) || relativePath.startsWith('..' + sep) ? saved.destination : relativePath);
    const command = 'nes apply ' + JSON.stringify(commandPath) + ' --registry ' + JSON.stringify(options.registry);
    writeOutput(renderApplyCommand(plan, command, outputColors));
  });

interface ApplicationOptions { registry: string; yes?: boolean; dryRun?: boolean; force?: boolean; diff?: boolean }

async function applySelectedPlan(plan: unknown, domainName: string, options: ApplicationOptions): Promise<void> {
  const domain = resolveDomain(await loadRegistry(resolve(options.registry)), domainName);
  let presented: ApplyPreview | undefined;
  const result = await applyPlan(plan, {
    project: process.cwd(), home: homedir(), domain,
    ...(options.force ? { force: true } : {}), ...(options.dryRun ? { dryRun: true } : {}),
    approve: async (...[, preview]) => {
      presented = preview;
      writeOutput(renderApplication(preview, outputColors, options.diff));
      if (options.dryRun || options.yes) return true;
      if (!process.stdin.isTTY || !process.stdout.isTTY) throw new UsageError('Without a terminal, application requires --yes or --dry-run.');
      return confirm({ message: 'Apply these changes?', default: false });
    }
  });
  if (result === 'applied' && presented) writeOutput(renderApplicationResult(presented, outputColors));
  else writeOutput((result === 'previewed' ? 'Dry run complete; no changes written.' : 'Application declined; no changes written.') + '\n');
  if (result === 'declined') process.exitCode = 4;
}

const applicationCommand = (name: string) => program.command(name)
  .addOption(registryOption())
  .option('--yes', 'approve the displayed changes without prompting')
  .option('--dry-run', 'validate and preview without writing')
  .option('--diff', 'include the full unified diff in the preview')
  .option('--force', 'accept dirty or non-Git project state; never bypasses target or hash checks')
  .allowExcessArguments(false);

applicationCommand('apply')
  .description('preview and apply a reviewed TypeScript Adoption Plan')
  .argument('<plan>', 'Adoption Plan JSON file')
  .action(async (path: string, options: ApplicationOptions) => {
    const plan = await readAdoptionPlan(resolve(path));
    const domain = (plan as { domain?: unknown } | null)?.domain;
    if (typeof domain !== 'string') throw new Error('Invalid Adoption Plan: missing domain.');
    await applySelectedPlan(plan, domain, options);
  });

applicationCommand('install')
  .description('plan, preview and install one TypeScript skill, rule or development library')
  .argument('<type>', 'skill, rule or library')
  .argument('<artifact-id>', 'nes-doctor-typescript, typescript, or a supported tooling package name')
  .addOption(new Option('--host <host>', 'agent host').choices(['codex', 'claude-code']).default('codex'))
  .addOption(new Option('--scope <scope>', 'artifact installation scope').choices(['user', 'project']).default('user'))
  .action(async (type: string, id: string, options: ApplicationOptions & { host: 'codex' | 'claude-code'; scope: 'user' | 'project' }) => {
    const registry = await loadRegistry(resolve(options.registry));
    const domain = resolveDomain(registry, 'typescript');
    const plan = await createInstallPlan({ registry, domain, project: await scanProject(process.cwd()), gates: typescriptGates, engineVersion },
      { type, id, host: options.host, scope: options.scope, home: homedir() });
    await applySelectedPlan(plan, domain.id, options);
  });

const requirements = program.command('requirements').description('list and show canonical requirements').allowExcessArguments(false);
requirements.command('list')
  .description('list the requirements of a domain')
  .argument('<domain>', 'domain ID or alias')
  .addOption(registryOption())
  .option('--category <category>', 'list only this category (repeatable)', collect)
  .addOption(formatOption())
  .allowExcessArguments(false)
  .action(async (domainName: string, options: { registry: string; category?: string[]; format: string }) => {
    const domain = resolveDomain(await loadRegistry(resolve(options.registry)), domainName);
    const categories = [...new Set(domain.requirements.map(r => r.category))];
    const unknown = (options.category ?? []).filter(c => !categories.includes(c));
    if (unknown.length) throw new UsageError('Unknown category: ' + unknown.join(', ') + '. Available: ' + categories.join(', ') + '.');
    const selected = domain.requirements.filter(r => !options.category || options.category.includes(r.category));
    writeOutput(options.format === 'json' ? JSON.stringify(selected, null, 2) + '\n'
      : selected.map(r => r.id.padEnd(11) + ' ' + r.level.padEnd(6) + ' ' + r.category.padEnd(14) + ' ' + r.title).join('\n') + '\n');
  });
requirements.command('show')
  .description('show requirements with their strategies and semantic guidance')
  .argument('<ids...>', 'requirement IDs')
  .addOption(registryOption())
  .addOption(formatOption())
  .action(async (ids: string[], options: { registry: string; format: string }) => {
    const found = findRequirements(await loadRegistry(resolve(options.registry)), ids);
    writeOutput(options.format === 'json' ? JSON.stringify(found, null, 2) + '\n' : found.map(renderRequirement).join('\n\n') + '\n');
  });

const report = program.command('report').description('work with Diagnostic Reports').allowExcessArguments(false);
report.command('validate')
  .description('validate a report, or a derived report against its original; exits 0 when valid and 1 when invalid')
  .argument('<report>', 'report JSON file')
  .option('--original <report>', 'original report a derived report must preserve')
  .addOption(registryOption())
  .allowExcessArguments(false)
  .action(async (path: string, options: { original?: string; registry: string }) => {
    const read = async (file: string): Promise<unknown> => {
      const parsed = parseContractJson(await readFile(resolve(file), 'utf8'));
      if (!parsed.valid) throw new Error(file + ': ' + parsed.diagnostics.map(d => d.message).join('; '));
      return parsed.value;
    };
    const input = await read(path);
    const doctor = (input as { doctor?: unknown } | null)?.doctor;
    const registry = await loadRegistry(resolve(options.registry));
    const domain = typeof doctor === 'string' ? resolveDomain(registry, doctor) : undefined;
    const result = validateReport(input, {
      ...(domain ? { requirements: domain.requirements } : {}), ...(options.original ? { original: await read(options.original) } : {})
    });
    for (const diagnostic of result.diagnostics) writeOutput('error ' + diagnostic.code + ' ' + (diagnostic.path || '/') + ': ' + diagnostic.message + '\n');
    for (const warning of result.warnings) writeOutput('warning ' + warning.code + ' ' + (warning.path || '/') + ': ' + warning.message + '\n');
    writeOutput((result.valid ? outputColors.green('Report is valid.') : outputColors.red('Report is invalid.')) + '\n');
    process.exitCode = result.valid ? 0 : 1;
  });

try {
  if (process.argv.length === 2) {
    program.outputHelp();
  } else {
    await program.parseAsync(process.argv);
  }
} catch (error) {
  if (error instanceof CommanderError) {
    // Help and version are successful exits; every parser failure is a usage error.
    process.exitCode = error.exitCode === 0 ? 0 : USAGE_ERROR;
  } else {
    const interrupted = error instanceof Error && ['ExitPromptError', 'AbortPromptError'].includes(error.name);
    writeOutput(errorColors.red('error: ' + (interrupted ? 'Operation interrupted before writing.' : error instanceof Error ? error.message : String(error))) + '\n', process.stderr);
    process.exitCode = interrupted ? 130 : error instanceof UsageError ? USAGE_ERROR : 1;
  }
} finally {
  for (const [stream, ending] of outputStreams) {
    if (!ending.endsWith('\n\n')) stream.write(ending.endsWith('\n') ? '\n' : '\n\n');
  }
}
