import { expect, it } from 'vitest';
import pc from 'picocolors';
import { stripVTControlCharacters } from 'node:util';
import type { ApplyPreview } from '@nardini/nes-core';
import { renderApplication, renderApplicationResult } from '../src/render.js';

const preview = (): ApplyPreview => ({
  domain: 'typescript',
  targets: [
    { scope: 'project', root: '/project', changes: [
      { path: 'new.txt', operation: 'create', diff: 'new file\n+++ b/new.txt\n+PRIVATE CONTENT\n' },
      { path: 'config.json', operation: 'modify', diff: '--- a/config.json\n+++ b/config.json\n+PRIVATE CONTENT\n' },
      { path: 'old.txt', operation: 'delete', diff: 'deleted file\n--- a/old.txt\n-PRIVATE CONTENT\n' }
    ] },
    { scope: 'user', root: '/home/example', changes: [{ path: '.agents/skills/example/SKILL.md', operation: 'create', diff: 'new file\n+SKILL CONTENT\n' }] }
  ],
  limitations: [
    { code: 'DOCUMENTATION_REVIEW_REQUIRED', message: 'Review source.', requirementId: 'TS-DOC-004' },
    { code: 'DOCUMENTATION_REVIEW_REQUIRED', message: 'Review source.', requirementId: 'TS-DOC-004' },
    { code: 'DOCUMENTATION_REVIEW_REQUIRED', message: 'Review source.', requirementId: 'TS-DOC-005' },
    { code: 'REVIEW', message: 'Check compatibility.' }, { code: 'REVIEW', message: 'Check compatibility.' }
  ],
  instructions: [{ type: 'command', description: 'Install the dependencies.', command: 'pnpm install' },
    { command: 'pnpm install', description: 'Install the dependencies.', type: 'command' }]
});

it('lists every operation and scoped root, with unique review notes and no source or manual instructions', () => {
  const output = renderApplication(preview(), pc.createColors(false));
  expect(output).toContain('NES apply: typescript');
  expect(output).toContain('Project\n  /project');
  expect(output).toContain('User\n  /home/example');
  expect(output).toContain('+ CREATE  new.txt');
  expect(output).toContain('~ MODIFY  config.json');
  expect(output).toContain('- DELETE  old.txt');
  expect(output).toContain('4 files: 2 to create, 1 to modify, 1 to delete');
  expect(output.match(/Source documentation needs review/g)).toHaveLength(1);
  expect(output).toContain('TS-DOC-004, TS-DOC-005');
  expect(output.match(/Check compatibility\./g)).toHaveLength(1);
  expect(output).not.toContain('PRIVATE CONTENT');
  expect(output).not.toContain('SKILL CONTENT');
  expect(output).not.toContain('pnpm install');
  expect(output).not.toContain('Install the dependencies.');
  expect(output).not.toContain('Diff\n');
});

it('includes exact diffs only when requested and preserves the plain output under styling', () => {
  const data = preview();
  const colors = pc.createColors(true);
  const plain = renderApplication(data, pc.createColors(false), true);
  expect(plain).toContain('Diff\n');
  for (const target of data.targets) for (const change of target.changes) expect(plain).toContain(change.diff);
  const styled = renderApplication(data, colors, true);
  expect(styled).toContain(colors.green('+ CREATE'));
  expect(styled).toContain(colors.cyan('~ MODIFY'));
  expect(styled).toContain(colors.red('- DELETE'));
  expect(stripVTControlCharacters(styled)).toBe(plain);
});

it('summarizes completed operations and shows each manual instruction once with cyan commands', () => {
  const data = preview();
  const colors = pc.createColors(true);
  const output = renderApplicationResult(data, colors);
  const plain = stripVTControlCharacters(output);
  expect(plain).toContain('Applied: 2 files created, 1 file modified, 1 file deleted.');
  expect(plain.indexOf('Next steps (manual)')).toBeGreaterThan(plain.indexOf('Applied:'));
  expect(plain.match(/Install the dependencies\./g)).toHaveLength(1);
  expect(plain).toContain('\npnpm install\n');
  expect(output).toContain(colors.bold(colors.cyan('pnpm install')));
  expect(renderApplication({ ...data, targets: [] }, pc.createColors(false))).toContain('No changes to apply.');
  expect(renderApplicationResult({ ...data, targets: [], instructions: [] }, pc.createColors(false))).toBe('No changes to apply.\n');
});
