import type { GatePack } from '@nardini/nes-core';
import { checks, hasTypeScript } from './checks.js';

/**
 * Trusted checks and conditions for the TypeScript standard.
 *
 * @remarks
 * Checks read project files as data with pinned parsers; they never import or
 * execute project code and never write.
 */
export const typescriptGates: GatePack = {
  checks,
  conditions: { 'project.has-typescript': hasTypeScript }
};
