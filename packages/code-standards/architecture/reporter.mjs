import { formatDiagnostic } from './diagnostic.mjs';

export function formatReport(report) {
  const output = [
    '',
    '🧬 Rod Code Standards',
    '────────────────────────────────────────',
    '',
  ];

  for (const item of report.violations) {
    output.push(
      formatDiagnostic(item, Boolean(process.stdout.isTTY)),
      '',
    );
  }

  for (const error of report.errors) {
    output.push(
      `✕ ${error.file}`,
      `  ${error.message}`,
      '',
    );
  }

  const summary = report.summary;

  output.push(
    '────────────────────────────────────────',
    `Files scanned:   ${summary.scannedFiles}`,
    `Affected files:  ${summary.affectedFiles}`,
    `Violations:      ${summary.violations}`,
    `Errors:          ${summary.errors}`,
    `Duration:        ${summary.durationMs}ms`,
    '',
    report.ok
      ? '✓ Architecture checks passed'
      : '✕ Architecture checks failed',
  );

  if (report.baseline) {
    output.push(
      '',
      'Baseline',
      `Known violations: ${report.baseline.known}`,
      `New violations:   ${report.baseline.introduced}`,
      `Resolved entries: ${report.baseline.resolved}`,
    );
  }

  return output.join('\n');
}
