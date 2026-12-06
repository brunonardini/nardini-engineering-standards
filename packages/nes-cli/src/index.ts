#!/usr/bin/env node
import { engineVersion } from '@nardini/nes-core';
const args = process.argv.slice(2);
if (args.length === 1 && (args[0] === 'version' || args[0] === '--version')) {
  console.log(`NES engine ${engineVersion}\nRegistry: not resolved`);
} else if (args.length === 0 || (args.length === 1 && ['--help', '-h'].includes(args[0] ?? ''))) {
  console.log('NES — Engineering excellence, by design.\n\nUsage: nes [--help | --version | version]\n\nOnly help and engine version reporting are implemented.\nConsumer init, install, sync, validate, update, and list are planned.');
} else {
  console.error(`Unsupported command: ${args.join(' ')}. Run nes --help for available functionality.`);
  process.exitCode = 1;
}
