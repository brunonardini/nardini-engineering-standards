import { resolve } from 'node:path';
import type { AdoptionPlan, ApplyPreview, Change, DiagnosticReport, EngineeringRequirement, Limitation } from '@nardini/nes-core';
import type { Colors } from 'picocolors/types.js';

/** Findings shown per requirement in text output; JSON output always carries every finding. */
const FINDING_LIMIT = 20;
/** Keep terminal summaries readable; the saved JSON retains every detail. */
const PLAN_DETAIL_LIMIT = 8;

/** Show every proposed file once per resolved scope; source content is opt-in. */
export function renderApplication(preview: ApplyPreview, colors: Colors, showDiff = false): string {
  const changes = preview.targets.flatMap(target => target.changes);
  const labels = { create: '+ CREATE', modify: '~ MODIFY', delete: '- DELETE' };
  const paint = { create: colors.green, modify: colors.cyan, delete: colors.red };
  const lines = [colors.bold('NES apply: ' + preview.domain)];
  for (const target of preview.targets) {
    lines.push('', colors.bold(target.scope === 'project' ? 'Project' : 'User'), '  ' + colors.dim(target.root), '');
    for (const change of target.changes) lines.push('  ' + paint[change.operation](labels[change.operation]) + '  ' + change.path);
  }
  const count = (operation: Change['operation']): number => changes.filter(change => change.operation === operation).length;
  lines.push('', changes.length ? changes.length + (changes.length === 1 ? ' file: ' : ' files: ') + count('create') + ' to create, ' + count('modify') + ' to modify, ' + count('delete') + ' to delete' : 'No changes to apply.');
  const notes = new Set<string>();
  const documentation = new Set<string>();
  for (const limitation of preview.limitations) {
    if (limitation.code === 'DOCUMENTATION_REVIEW_REQUIRED' && limitation.requirementId) documentation.add(limitation.requirementId);
    else notes.add(limitation.message);
  }
  if (documentation.size) notes.add('Source documentation needs review: ' + [...documentation].join(', ') + '.');
  if (notes.size) lines.push('', colors.yellow(colors.bold('Review notes')), ...[...notes].map(note => '  ' + colors.yellow('!') + ' ' + note));
  if (showDiff && changes.length) {
    lines.push('', colors.bold('Diff'));
    for (const target of preview.targets) lines.push('', target.root, ...target.changes.map(change => change.diff));
  }
  return lines.join('\n') + '\n\n';
}

/** Report completed operations and manual instructions only after successful application. */
export function renderApplicationResult(preview: ApplyPreview, colors: Colors): string {
  const changes = preview.targets.flatMap(target => target.changes);
  const operations = (['create', 'modify', 'delete'] as const).flatMap(operation => {
    const count = changes.filter(change => change.operation === operation).length;
    const past = { create: 'created', modify: 'modified', delete: 'deleted' };
    return count ? [count + (count === 1 ? ' file ' : ' files ') + past[operation]] : [];
  });
  const lines = [colors.green(operations.length ? 'Applied: ' + operations.join(', ') + '.' : 'No changes to apply.')];
  const seen = new Set<string>();
  for (const instruction of preview.instructions) {
    const key = JSON.stringify([instruction.type, instruction.description, instruction.command ?? '']);
    if (seen.has(key)) continue;
    if (!seen.size) lines.push('', colors.bold('Next steps (manual)'));
    seen.add(key);
    lines.push('  - ' + instruction.description);
    if (instruction.type === 'command' && instruction.command) lines.push('', colors.bold(colors.cyan(instruction.command)), '');
  }
  return lines.join('\n') + '\n';
}

/** Distinguish verified automatic compliance from unresolved or manual-only work. */
export function renderPlanningStatus(report: DiagnosticReport, colors: Colors): string {
  const automatic = report.assessments.filter(assessment => report.requirements.some(requirement => requirement.id === assessment.requirementId &&
    requirement.strategies.some(strategy => strategy.id === assessment.strategyId && strategy.type === 'deterministic' && strategy.purpose === 'verification')));
  const compliant = automatic.some(assessment => assessment.status === 'PASS') && automatic.every(assessment => ['PASS', 'NOT_APPLICABLE'].includes(assessment.status));
  const lines = compliant ? [colors.green('Project is already compliant with the automatically checked requirements in this assessment.')] : [];
  const unresolved = [...new Set(report.assessments.filter(assessment => !['PASS', 'NOT_APPLICABLE'].includes(assessment.status)).map(assessment => assessment.requirementId))];
  if (unresolved.length) lines.push('Requirements still needing changes or review: ' + unresolved.join(', ') + '.');
  return lines.length ? lines.join('\n') + '\n\n' : '';
}

/** Present planned destinations and review notes without printing source content or implying application. */
export function renderPlan(plan: AdoptionPlan, destination: string, roots: { project: string; user: string }, colors: Colors): string {
  const sections = [plan.project, ...plan.artifacts.map(artifact => artifact.plan)];
  const changes = sections.flatMap(section => section.changes);
  const counts = (operation: Change['operation']): number => changes.filter(change => change.operation === operation).length;
  const total = (operation: Change['operation'], paint: (text: string) => string): string =>
    (counts(operation) ? paint : colors.dim)(counts(operation) + ' to ' + operation);
  const lines = ['', colors.bold('NES plan: ' + plan.domain), '', colors.bold('Planned changes')];
  const showChanges = (files: readonly Change[], root: string, indent = '  '): void => {
    const paint = { create: colors.green, modify: colors.cyan, delete: colors.red };
    for (const change of files.slice(0, PLAN_DETAIL_LIMIT)) lines.push(indent + paint[change.operation](('WILL ' + change.operation.toUpperCase()).padEnd(11)) + '  ' + resolve(root, change.path));
    if (files.length > PLAN_DETAIL_LIMIT) lines.push(indent + colors.dim('... ' + (files.length - PLAN_DETAIL_LIMIT) + ' more files in the saved plan.'));
  };
  if (plan.artifacts.length) {
    for (const artifact of plan.artifacts) {
      const host = artifact.host === 'codex' ? 'Codex' : 'Claude Code';
      lines.push('  ' + colors.bold(artifact.id) + colors.dim(' | ' + host + ' | ' + artifact.scope + ' scope'));
      if (artifact.plan.changes.length) showChanges(artifact.plan.changes, roots[artifact.scope], '    ');
      else lines.push('    No file changes planned.');
    }
  } else lines.push('  No agent artifacts selected.');
  lines.push('', colors.bold('Project'), '  ' + colors.dim(roots.project));
  if (plan.project.changes.length) showChanges(plan.project.changes, roots.project);
  else lines.push('  No project file changes.');
  lines.push('', colors.bold('Summary'),
    '  ' + plan.selections.length + (plan.selections.length === 1 ? ' choice selected' : ' choices selected') + ' | '
      + changes.length + (changes.length === 1 ? ' file change planned' : ' file changes planned'),
    '  ' + total('create', colors.green) + ' | ' + total('modify', colors.cyan) + ' | ' + total('delete', colors.red),
    '', colors.green(colors.bold('Plan saved')), '  ' + colors.bold(colors.cyan(destination)));
  const notes = new Map<string, Limitation[]>();
  for (const limitation of sections.flatMap(section => section.limitations ?? [])) {
    const group = notes.get(limitation.code) ?? [];
    if (!group.some(note => note.message === limitation.message && note.requirementId === limitation.requirementId)) group.push(limitation);
    notes.set(limitation.code, group);
  }
  const instructions = [...new Set(sections.flatMap(section => section.instructions.map(instruction => instruction.description)))];
  if (notes.size || instructions.length) {
    lines.push('', colors.yellow(colors.bold('Review notes')));
    for (const [code, group] of notes) {
      if (code === 'DEPENDENCY_VERSION_PRESERVED') {
        lines.push('  ' + colors.yellow('!') + ' ' + group.length + ' existing dependency declarations preserved; version compatibility needs review.');
      } else if (code === 'DOCUMENTATION_REVIEW_REQUIRED') {
        const ids = [...new Set(group.flatMap(note => note.requirementId ? [note.requirementId] : []))];
        lines.push('  ' + colors.yellow('!') + ' Source documentation needs review' + (ids.length ? ': ' + ids.join(', ') : '') + '.');
      } else {
        for (const note of group.slice(0, PLAN_DETAIL_LIMIT)) lines.push('  ' + colors.yellow('!') + ' ' + note.message + colors.dim(' [' + code + ']'));
        if (group.length > PLAN_DETAIL_LIMIT) lines.push('  ' + colors.dim('... ' + (group.length - PLAN_DETAIL_LIMIT) + ' more notes in the saved plan.'));
      }
    }
  }
  if (instructions.length) {
    lines.push('  Follow-up after application:');
    for (const description of instructions.slice(0, PLAN_DETAIL_LIMIT)) lines.push('    - ' + description);
    if (instructions.length > PLAN_DETAIL_LIMIT) lines.push('    ' + colors.dim('... ' + (instructions.length - PLAN_DETAIL_LIMIT) + ' more instructions in the saved plan.'));
  }
  lines.push('', colors.dim('Only the plan document was written. No planned changes were applied.'), '');
  return lines.join('\n') + '\n';
}

/** Keep the complete command on its own line, without a prompt prefix that could be copied. */
export function renderApplyCommand(plan: AdoptionPlan, command: string, colors: Colors): string {
  if (!plan.project.changes.length && !plan.artifacts.some(artifact => artifact.plan.changes.length)) {
    return colors.bold('No changes to apply.') + '\n\n';
  }
  return [colors.bold('Next step: review and apply the plan'), '', colors.bold(colors.cyan(command)), '',
    'Lists the files and asks for confirmation before making changes. Use --diff to inspect the full diff.', ''].join('\n') + '\n';
}

type Outcome = 'FAIL' | 'WARN' | 'PASS' | 'N/A' | 'REVIEW';

/**
 * Presentation-only outcome per requirement.
 *
 * @remarks
 * A failed SHOULD or MAY requirement is a FAIL in the report data; the text
 * view labels it WARN because it does not block mandatory compliance.
 */
function outcome(report: DiagnosticReport, requirement: DiagnosticReport['requirements'][number]): Outcome {
  const results = report.assessments.filter(a => a.requirementId === requirement.id);
  if (results.some(a => a.status === 'FAIL')) return requirement.level === 'MUST' ? 'FAIL' : 'WARN';
  if (results.length && results.every(a => a.status === 'NOT_APPLICABLE')) return 'N/A';
  if (results.length && results.every(a => a.status === 'PASS')) return 'PASS';
  return 'REVIEW';
}

export function renderText(report: DiagnosticReport, requirements: readonly EngineeringRequirement[], colors: Colors): string {
  const paint: Record<Outcome, (text: string) => string> = { FAIL: colors.red, WARN: colors.yellow, PASS: colors.green, 'N/A': colors.dim, REVIEW: colors.cyan };
  const byId = new Map(requirements.map(r => [r.id, r]));
  const lines: string[] = [];
  const { summary } = report;
  lines.push(colors.bold('NES doctor: ' + report.doctor + ' ' + report.versions.standards[report.doctor])
    + colors.dim(' (Registry ' + report.versions.registry + ', engine ' + report.versions.engine + ')'));
  const compliance = summary.compliance === 'non_compliant' ? colors.red(summary.compliance)
    : summary.compliance === 'compliant' ? colors.green(summary.compliance) : colors.yellow(summary.compliance);
  lines.push('Mandatory compliance: ' + compliance);
  lines.push('Requirements: ' + summary.requirements.total + ' total, ' + summary.requirements.passed + ' passed, '
    + summary.requirements.failed + ' failed, ' + summary.requirements.notApplicable + ' not applicable, ' + summary.requirements.unresolved + ' unresolved');
  lines.push('Findings: ' + summary.findings.violations + ' violations, ' + summary.findings.candidates + ' candidates');
  const categories = [...new Set(report.requirements.map(r => byId.get(r.id)?.category ?? 'other'))];
  for (const category of categories) {
    lines.push('', colors.bold(category));
    for (const snapshot of report.requirements.filter(r => (byId.get(r.id)?.category ?? 'other') === category)) {
      const label = outcome(report, snapshot);
      lines.push('  ' + paint[label](label.padEnd(6)) + ' ' + snapshot.id.padEnd(11) + ' ' + snapshot.level.padEnd(6) + ' ' + (byId.get(snapshot.id)?.title ?? ''));
      const findings = report.assessments.filter(a => a.requirementId === snapshot.id).flatMap(a => a.findings);
      for (const finding of findings.slice(0, FINDING_LIMIT)) {
        const where = finding.location ? finding.location.file + (finding.location.line ? ':' + finding.location.line + (finding.location.column ? ':' + finding.location.column : '') : '') : '';
        lines.push('         ' + colors.dim(finding.kind) + ' ' + where + '  ' + finding.message);
      }
      if (findings.length > FINDING_LIMIT) lines.push('         ' + colors.dim('… and ' + (findings.length - FINDING_LIMIT) + ' more; use --format json for every finding.'));
    }
  }
  if (report.limitations.length) {
    lines.push('', colors.bold('Limitations'));
    for (const limitation of report.limitations) lines.push('  ' + limitation.code + ': ' + limitation.message);
  }
  return lines.join('\n') + '\n';
}

export function renderRequirement(requirement: EngineeringRequirement): string {
  const lines = [
    requirement.id + ' ' + requirement.title,
    '  Level: ' + requirement.level + '  Category: ' + requirement.category + '  Severity: ' + (requirement.severity ?? 'medium'),
    '  ' + requirement.description
  ];
  for (const strategy of requirement.assessment.strategies) {
    lines.push('  Strategy ' + strategy.id + ' (' + strategy.type + ', ' + strategy.purpose + ')' + (strategy.check ? ': ' + strategy.check : ''));
    for (const guidance of strategy.guidance ?? []) lines.push('    - ' + guidance);
  }
  if (requirement.recommendation) lines.push('  Recommendation: ' + requirement.recommendation.summary);
  return lines.join('\n');
}
