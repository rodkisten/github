#!/usr/bin/env node

import { parseArgs } from 'node:util';
import { audit } from '../architecture/audit.mjs';
import {
  compareBaseline,
  loadBaseline,
  saveBaseline,
} from '../architecture/baseline.mjs';
import { formatReport } from '../architecture/reporter.mjs';

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      json: { type: 'boolean' },
      baseline: { type: 'string' },
      'write-baseline': { type: 'string' },
      'report-only': { type: 'boolean' },
      help: { type: 'boolean', short: 'h' },
    },
  });

  if (values.help) {
    console.log(`
Rod Code Standards

Usage:
  rod-standards [paths...] [options]

Options:
  --json          Machine-readable JSON report
  --report-only   Do not fail on policy violations
  --baseline FILE        Compare against existing debt
  --write-baseline FILE  Record current debt in a new file
  -h, --help             Show help

Exit codes:
  0  Passed or report-only
  1  Architecture violations
  2  Execution or parsing errors
`);
    return;
  }

  const report = await audit(
    positionals.length ? positionals : ['.'],
  );

  if (values.baseline && values['write-baseline']) {
    throw new Error('Choose baseline comparison or creation');
  }

  if (values['write-baseline']) {
    await saveBaseline(values['write-baseline'], report);
  }

  if (values.baseline) {
    const baseline = await loadBaseline(values.baseline);
    const comparison = compareBaseline(report, baseline);

    report.baseline = {
      known: comparison.known.length,
      introduced: comparison.introduced.length,
      resolved: comparison.resolved.length,
    };

    report.knownViolations = comparison.known;
    report.violations = comparison.introduced;

    report.summary.violations = report.violations.length;
    report.summary.affectedFiles = new Set(
      report.violations.map(item => item.file),
    ).size;

    report.ok =
      report.violations.length === 0 &&
      report.errors.length === 0;
  }

  console.log(
    values.json
      ? JSON.stringify(report, null, 2)
      : formatReport(report),
  );

  process.exitCode = report.errors.length
    ? 2
    : report.violations.length && !values['report-only'] && !values['write-baseline']
      ? 1
      : 0;
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 2;
});
