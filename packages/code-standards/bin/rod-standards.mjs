#!/usr/bin/env node

import { parseArgs } from 'node:util';
import { audit } from '../architecture/audit.mjs';
import { formatReport } from '../architecture/reporter.mjs';

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      json: { type: 'boolean' },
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
  -h, --help      Show help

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

  console.log(
    values.json
      ? JSON.stringify(report, null, 2)
      : formatReport(report),
  );

  process.exitCode = report.errors.length
    ? 2
    : report.violations.length && !values['report-only']
      ? 1
      : 0;
}

main().catch(error => {
  console.error(error.message);
  process.exitCode = 2;
});
