import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const cli = fileURLToPath(
  new URL('../bin/rod-standards.mjs', import.meta.url),
);

async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(), 'rod-knip-'));

  t.after(() => rm(root, {
    recursive: true,
    force: true,
  }));

  await writeFile(
    join(root, 'package.json'),
    JSON.stringify({
      name: 'knip-fixture',
      version: '1.0.0',
      type: 'module',
      main: 'index.js',
    }),
  );

  await writeFile(
    join(root, 'knip.json'),
    JSON.stringify({
      entry: ['index.js'],
      project: ['*.js'],
    }),
  );

  await writeFile(
    join(root, 'index.js'),
    'console.log("hello");\n',
  );

  return root;
}

function run(root, ...args) {
  return spawnSync(
    process.execPath,
    [cli, ...args, '--json'],
    { cwd: root, encoding: 'utf8' },
  );
}

test('unused detects orphan source files', async t => {
  const root = await fixture(t);

  await writeFile(
    join(root, 'orphan.js'),
    'export const orphan = true;\n',
  );

  const result = run(root, 'unused');

  assert.equal(result.status, 1, result.stderr);

  const report = JSON.parse(result.stdout);

  assert.equal(report.errors.length, 0);
  assert.ok(report.scope.scanners.includes('knip'));

  assert.ok(report.violations.some(
    issue => issue.rule === 'knip/unused-file'
      && issue.file === 'orphan.js',
  ));
});

test('Knip baseline prevents new dead code', async t => {
  const root = await fixture(t);

  await writeFile(
    join(root, 'old.js'),
    'export const old = true;\n',
  );

  const baseline = join(root, 'baseline.json');

  const created = run(
    root, 'unused', '--write-baseline', baseline,
  );

  assert.equal(created.status, 0, created.stderr);

  const known = run(
    root, 'unused', '--baseline', baseline,
  );

  assert.equal(known.status, 0, known.stderr);

  await writeFile(
    join(root, 'new.js'),
    'export const added = true;\n',
  );

  const regression = run(
    root, 'unused', '--baseline', baseline,
  );

  assert.equal(regression.status, 1, regression.stderr);

  const report = JSON.parse(regression.stdout);

  assert.ok(report.violations.some(
    issue => issue.file === 'new.js',
  ));
});

test('Knip rejects partial repository scans', async t => {
  const root = await fixture(t);

  const result = run(root, 'index.js', '--unused');

  assert.equal(result.status, 2);
});

test('Knip baseline cannot be used for AST-only audit', async t => {
  const root = await fixture(t);
  const baseline = join(root, 'baseline.json');

  const created = run(
    root, 'unused', '--write-baseline', baseline,
  );

  assert.equal(created.status, 0, created.stderr);

  const result = run(root, '.', '--baseline', baseline);

  assert.equal(result.status, 2);
});
