import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  mkdtempSync,
  writeFileSync,
  rmSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { scanQuality } from '../architecture/full-scan.mjs';

const cli = fileURLToPath(
  new URL('../bin/rod-standards.mjs', import.meta.url),
);

const validReport = {
  schemaVersion: 1,
  errors: [],
  duplicates: { duplicates: [] },
  architecture: {
    summary: { violations: [] },
  },
};

function fixture(t, report, status = 0) {
  const directory = mkdtempSync(
    join(tmpdir(), 'rod-full-test-'),
  );

  t.after(() => rmSync(directory, {
    recursive: true,
    force: true,
  }));

  const scanner = join(directory, 'scanner.mjs');
  const source = join(directory, 'example.ts');

  writeFileSync(source, 'export const value = 1;');

  writeFileSync(scanner, `
import { writeFileSync } from 'node:fs';

writeFileSync(
  process.env.QUALITY_OUTPUT,
  ${JSON.stringify(JSON.stringify(report))}
);

console.log('Scanner noise');

process.exitCode = ${status};
`);

  return {
    scanner,
    source,
    directory,

    run(...args) {
      return spawnSync(
        process.execPath,
        [
          cli,
          source,
          '--full',
          '--scanner',
          scanner,
          '--json',
          ...args,
        ],
        {
          cwd: directory,
          encoding: 'utf8',
        },
      );
    },
  };
}

test('full scan combines scanner reports', async t => {
  const project = fixture(t, validReport);

  const result = await scanQuality(
    [project.source],
    { scanner: project.scanner },
  );

  assert.deepEqual(result.errors, []);
  assert.deepEqual(result.violations, []);
});

test('scanner stdout does not corrupt CLI JSON', t => {
  const project = fixture(t, validReport);
  const result = project.run();

  assert.equal(result.status, 0, result.stderr);
  assert.equal(JSON.parse(result.stdout).ok, true);
});

test('scanner failures cannot pass in report-only mode', t => {
  const project = fixture(t, {
    ...validReport,
    errors: [{
      tool: 'architecture',
      message: 'Scanner failed',
    }],
  }, 1);

  const result = project.run('--report-only');

  assert.equal(result.status, 2);
  assert.equal(JSON.parse(result.stdout).ok, false);
});

test('dependency violations fail full scan', t => {
  const project = fixture(t, {
    ...validReport,
    architecture: {
      summary: {
        violations: [{
          from: 'a.ts',
          to: 'b.ts',
          rule: {
            name: 'no-circular',
            severity: 'error',
          },
        }],
      },
    },
  });

  const result = project.run();

  assert.equal(result.status, 1);
  assert.equal(
    JSON.parse(result.stdout).violations[0].rule,
    'dependency/no-circular',
  );
});

test('full scan rejects conflicting imported reports', t => {
  const project = fixture(t, validReport);

  assert.equal(
    project.run(
      '--dependency-report',
      'external.json',
    ).status,
    2,
  );
});

test('full scan cannot overwrite an unscoped baseline', t => {
  const project = fixture(t, validReport);

  assert.equal(
    project.run(
      '--update-baseline',
      'baseline.json',
    ).status,
    2,
  );
});

test('invalid scanner reports are rejected', async t => {
  const project = fixture(t, {});

  await assert.rejects(
    scanQuality(
      [project.source],
      { scanner: project.scanner },
    ),
    /Invalid quality scanner report/,
  );
});
