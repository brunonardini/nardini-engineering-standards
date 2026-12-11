#!/usr/bin/env node
import { open, readFile, writeFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { resolve } from 'node:path';
import {
  createPlan, diffChangePlan, engineVersion, findRequirements, loadRegistry, parseContractJson, preparePlan, resolveDomain, runDoctor, scanProject, UsageError, validateReport
} from '@nardini/nes-core';
import type { DiagnosticReport, GatePack } from '@nardini/nes-core';
import { typescriptGates } from '@nardini/nes-gates/typescript';
import { Command, CommanderError, Option } from 'commander';
import pc from 'picocolors';
import { checkbox, select } from '@inquirer/prompts';
import { renderRequirement, renderText } from './render.js';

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
    outputError: (message, write) => write(errorColors.red(message))
  })
  .addHelpText('after', '\nRegistry content is read from --registry <path> until Registry downloads are implemented.\nPlanned: apply, install <type> <artifact-id>, and report render.')
  .exitOverride();

program.command('version')
  .description('report engine version and unresolved Registry')
  .allowExcessArguments(false)
  .action(() => console.log(versionOutput));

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
  else process.stdout.write(output);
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
  .option('--output <path>', 'plan destination; defaults to nes-<canonical-domain>-plan.json; never overwrites')
  .allowExcessArguments(false)
  .action(async (domainName: string, options: { registry: string; category?: string[]; include?: string[]; all?: boolean; list?: boolean; scope?: 'user' | 'project'; output?: string }) => {
    if (options.all && options.include) throw new UsageError('--all and --include cannot be combined.');
    if (options.include?.includes('none') && options.include.length !== 1) throw new UsageError('--include none cannot be combined with other choices.');
    const registry = await loadRegistry(resolve(options.registry));
    const domain = resolveDomain(registry, domainName);
    const project = await scanProject(process.cwd());
    const context = { registry, domain, project, gates: GATES[domain.id] ?? NO_GATES, engineVersion, ...(options.category ? { categories: options.category } : {}) };
    const prepared = await preparePlan(context);
    if (options.list) { process.stdout.write(JSON.stringify(prepared.choices, null, 2) + '\n'); return; }
    const interactive = Boolean(process.stdin.isTTY && process.stdout.isTTY);
    if (!interactive && !options.all && !options.include) throw new UsageError('Without a terminal, select --include <choice> or --all. Use --list to discover choices.');
    const selections = options.all ? prepared.choices.map(choice => choice.id) : options.include
      ? options.include.filter(id => id !== 'none')
      : await checkbox({ message: 'Select changes to include. Unselected requirements remain pending.', choices: prepared.choices.map(choice => ({ name: choice.title, value: choice.id })) });
    const hasArtifacts = selections.some(id => id.startsWith('skill:') || id.startsWith('rule:'));
    const scope = options.scope ?? (interactive && hasArtifacts ? await select({ message: 'Agent artifact scope', choices: [{ name: 'User (recommended)', value: 'user' as const }, { name: 'Project', value: 'project' as const }] }) : 'user');
    const plan = await createPlan({ ...context, selections, hostScope: scope, home: homedir() }, prepared);
    const destination = resolve(options.output ?? 'nes-' + domain.id + '-plan.json');
    if ([...plan.project.changes, ...plan.artifacts.filter(a => a.scope === 'project').flatMap(a => a.plan.changes)].some(change => resolve(project.root, change.path) === destination)) throw new UsageError('Plan output cannot be a planned destination.');
    const file = await open(destination, 'wx', 0o600);
    try { await file.writeFile(JSON.stringify(plan, null, 2) + '\n'); } finally { await file.close(); }
    console.log('Plan written to ' + destination + '. No planned changes were applied.');
    console.log('Agent artifact scope: ' + scope + '.');
    for (const section of [{ label: 'Project', plan: plan.project }, ...plan.artifacts.map(a => ({ label: a.host + ' ' + a.scope + ' ' + a.type + ' ' + a.id, plan: a.plan }))]) {
      console.log(section.label + ': ' + section.plan.changes.length + ' file change(s).');
      const current: Record<string, string | null> = Object.fromEntries(section.plan.changes.map(change => [change.path, null]));
      // Full before content is read from the declared target only for presentation.
      for (const change of section.plan.changes) if (change.operation !== 'create') {
        const artifact = plan.artifacts.find(a => a.plan === section.plan);
        current[change.path] = await readFile(resolve(artifact?.scope === 'user' ? homedir() : project.root, change.path), 'utf8');
      }
      for (const diff of diffChangePlan(section.plan, current)) process.stdout.write(diff.diff);
      for (const instruction of section.plan.instructions) console.log('Next: ' + instruction.description);
      for (const limitation of section.plan.limitations ?? []) console.log('Pending [' + limitation.code + ']: ' + limitation.message);
    }
    console.log('Review the JSON plan. The apply command is not implemented yet.');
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
    process.stdout.write(options.format === 'json' ? JSON.stringify(selected, null, 2) + '\n'
      : selected.map(r => r.id.padEnd(11) + ' ' + r.level.padEnd(6) + ' ' + r.category.padEnd(14) + ' ' + r.title).join('\n') + '\n');
  });
requirements.command('show')
  .description('show requirements with their strategies and semantic guidance')
  .argument('<ids...>', 'requirement IDs')
  .addOption(registryOption())
  .addOption(formatOption())
  .action(async (ids: string[], options: { registry: string; format: string }) => {
    const found = findRequirements(await loadRegistry(resolve(options.registry)), ids);
    process.stdout.write(options.format === 'json' ? JSON.stringify(found, null, 2) + '\n' : found.map(renderRequirement).join('\n\n') + '\n');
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
    for (const diagnostic of result.diagnostics) console.log('error ' + diagnostic.code + ' ' + (diagnostic.path || '/') + ': ' + diagnostic.message);
    for (const warning of result.warnings) console.log('warning ' + warning.code + ' ' + (warning.path || '/') + ': ' + warning.message);
    console.log(result.valid ? outputColors.green('Report is valid.') : outputColors.red('Report is invalid.'));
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
    process.stderr.write(errorColors.red('error: ' + (interrupted ? 'Planning interrupted; no plan was written.' : error instanceof Error ? error.message : String(error))) + '\n');
    process.exitCode = interrupted ? 130 : error instanceof UsageError ? USAGE_ERROR : 1;
  }
}
