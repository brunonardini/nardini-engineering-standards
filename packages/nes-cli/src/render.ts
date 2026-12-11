import type { DiagnosticReport, EngineeringRequirement } from '@nardini/nes-core';
import type { Colors } from 'picocolors/types.js';

/** Findings shown per requirement in text output; JSON output always carries every finding. */
const FINDING_LIMIT = 20;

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
