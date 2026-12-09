#!/usr/bin/env node
import { engineVersion } from '@nardini/nes-core';
import { Command, CommanderError } from 'commander';
import pc from 'picocolors';

// Keep redirected output free of ANSI codes, even when FORCE_COLOR is inherited.
const useColor = !Object.hasOwn(process.env, 'NO_COLOR') && pc.isColorSupported;
const outputColors = pc.createColors(useColor && Boolean(process.stdout.isTTY));
const errorColors = pc.createColors(useColor && Boolean(process.stderr.isTTY));
const versionOutput = `NES engine ${outputColors.cyan(engineVersion)}\nRegistry: not resolved`;
/** EX_USAGE from sysexits: distinct from operational failure (1), non-compliance (2) and undetermined (3). */
const USAGE_ERROR = 64;

const program = new Command()
  .name('nes')
  .description('Nardini Engineering Standards (NES) — Engineering excellence, by design.')
  .version(versionOutput, '--version', 'report engine version and unresolved Registry')
  .allowExcessArguments(false)
  .showHelpAfterError()
  .configureOutput({
    outputError: (message, write) => write(errorColors.red(message))
  })
  .addHelpText('after', '\nOnly help and engine version reporting are implemented.\nPlanned: doctor, validate, install, fix, apply, requirements, report, and skills.')
  .exitOverride();

program.command('version')
  .description('report engine version and unresolved Registry')
  .allowExcessArguments(false)
  .action(() => console.log(versionOutput));

try {
  if (process.argv.length === 2) {
    program.outputHelp();
  } else {
    await program.parseAsync(process.argv);
  }
} catch (error) {
  if (!(error instanceof CommanderError)) throw error;
  // Help and version are successful exits; every parser failure is a usage error.
  process.exitCode = error.exitCode === 0 ? 0 : USAGE_ERROR;
}
