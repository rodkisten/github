import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import {
  mkdtempSync,
  writeFileSync,
  readFileSync,
  rmSync,
  existsSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const cli = fileURLToPath(
  new URL('../bin/rod-standards.mjs', import.meta.url),
);

function run(cwd, ...args) {
  const result = spawnSync(
    process.execPath,
    [cli, 'lint', ...args],
    { cwd, encoding: 'utf8' },
  );

  if (result.error) throw result.error;

  return result;
}

function expectStatus(result, status) {
  assert.equal(
    result.status,
    status,
    result.stdout + '\n' + result.stderr,
  );
}

function fixture(callback) {
  const cwd = mkdtempSync(join(tmpdir(), 'rod-oxlint-'));

  try {
    writeFileSync(
      join(cwd, '.oxlintrc.json'),
      JSON.stringify({
        categories: { correctness: 'off' },
        rules: { 'no-debugger': 'error' },
      }),
    );

    callback(cwd);
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
}

test('preserves bundled Oxlint version command', () => {
  fixture(cwd => {
    expectStatus(run(cwd, '--version'), 0);
  });
});

test('real lint baseline lifecycle', () => {
  fixture(cwd => {
    const source = join(cwd, 'example.js');
    const baseline = join(cwd, '.oxlint-baseline.json');

    writeFileSync(source, 'debugger;\n');

    expectStatus(run(cwd), 1);
    expectStatus(run(cwd, '--write-baseline'), 0);

    assert.ok(existsSync(baseline));

    const initial = readFileSync(baseline, 'utf8');

    expectStatus(run(cwd), 0);
    expectStatus(run(cwd, '--full'), 1);
    expectStatus(run(cwd, '--write-baseline'), 2);

    writeFileSync(source, '\n\n debugger;\n');

    expectStatus(run(cwd), 0);

    writeFileSync(source, 'debugger;\ndebugger;\n');

    const result = run(cwd, '--json');

    expectStatus(result, 1);

    const report = JSON.parse(result.stdout);

    assert.equal(report.summary.known, 1);
    assert.equal(report.summary.introduced, 1);

    expectStatus(run(cwd, '--update-baseline'), 1);

    assert.equal(
      readFileSync(baseline, 'utf8'),
      initial,
    );

    writeFileSync(source, 'export const value = 42;\n');

    expectStatus(run(cwd, '--update-baseline'), 0);

    assert.deepEqual(
      JSON.parse(readFileSync(baseline, 'utf8')).entries,
      {},
    );

    writeFileSync(source, 'debugger;\n');

    expectStatus(run(cwd), 1);
  });
});

test('invalid configuration cannot become baseline debt', () => {
  fixture(cwd => {
    writeFileSync(join(cwd, 'example.js'), 'debugger;\n');
    writeFileSync(join(cwd, '.oxlintrc.json'), '{invalid');

    expectStatus(run(cwd, '--write-baseline'), 2);

    assert.equal(
      existsSync(join(cwd, '.oxlint-baseline.json')),
      false,
    );
  });
});

test('syntax errors cannot become baseline debt', () => {
  fixture(cwd => {
    writeFileSync(join(cwd, 'example.js'), 'const = ;');

    expectStatus(run(cwd, '--write-baseline'), 2);

    assert.equal(
      existsSync(join(cwd, '.oxlint-baseline.json')),
      false,
    );
  });
});
