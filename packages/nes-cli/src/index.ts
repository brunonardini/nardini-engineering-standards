#!/usr/bin/env node
import { readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import {
  engineVersion, findRequirements, loadRegistry, parseContractJson, resolveDomain, runDoctor, scanProject, UsageError, validateReport
} from '@nardini/nes-core';
import type { DiagnosticReport, GatePack } from '@nardini/nes-core';
import { typescriptGates } from '@nardini/nes-gates/typescript';
import { Command, CommanderError, Option } from 'commander';
import pc from 'picocolors';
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
  .addHelpText('after', '\nRegistry content is read from --registry <path> until Registry downloads are implemented.\nPlanned: install, fix, apply, report render, and skills.')
  .exitOverride();

program.command('version')
  .description('report engine version and unresolved Registry')
  .allowExcessArguments(false)
  .action(() => console.log(versionOutput));

const registryOption = () => new Option('--registry <path>', 'Registry directory containing manifest.json and artifacts/').makeOptionMandatory();
const formatOption = () => new Option('--format <format>', 'output format').choices(['text', 'json']).default('text');
const collect = (value: string, previous: string[] = []): string[] => [...previous, value];

interface AssessOptions { registry: string; category?: string[]; format: 'text' | 'json'; output?: string }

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
  .action(async (domain: string, options: AssessOptions) => { await assess(domain, options); });

assessCommand('validate', 'enforce mandatory requirements; exits 2 when non-compliant and 3 when undetermined')
  .action(async (domain: string, options: AssessOptions) => {
    const report = await assess(domain, options);
    process.exitCode = report.summary.compliance === 'non_compliant' ? 2 : report.summary.compliance === 'undetermined' ? 3 : 0;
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
    process.stderr.write(errorColors.red('error: ' + (error instanceof Error ? error.message : String(error))) + '\n');
    process.exitCode = error instanceof UsageError ? USAGE_ERROR : 1;
  }
}
