export function formatReport(report) {
  const output = [
    '',
    '🧬 Rod Code Standards',
    '────────────────────────────────────────',
    '',
  ];

  for (const item of report.violations) {
    output.push(
      `✕ ${item.file}:${item.line}`,
      `  ${item.kind} ${item.name}`,
      item.message ?? `  ${item.lines} lines / ${item.limit} allowed`,
      `  ${item.rule}`,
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
