import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  discoverEligibleFiles,
  recoverEmptyReport,
} from '../quality/jscpd-eligibility.mjs';

const config = fileURLToPath(
  new URL('../quality/jscpd.json', import.meta.url),
);

const largeSource = Array.from(
  { length: 30 },
  (_, i) => `export const value${i} = ${i};`,
).join('\n') + '\n';

async function fixture(t, source) {
  const root = await mkdtemp(
    join(tmpdir(), 'rod-jscpd-test-'),
  );

  t.after(() => rm(root, {
    recursive: true,
    force: true,
  }));

  if (source !== undefined) {
    await writeFile(join(root, 'example.ts'), source);
  }

  return root;
}

test('small source produces a valid empty report', async t => {
  const root = await fixture(t, 'export const value = 42;\n');
  const report = await recoverEmptyReport([root], config);

  assert.deepEqual(report.duplicates, []);
  assert.equal(report.statistics.total.sources, 0);
});

test('empty directory produces a valid empty report', async t => {
  const root = await fixture(t);
  const report = await recoverEmptyReport([root], config);

  assert.deepEqual(report.duplicates, []);
});

test('eligible files cannot silently lose their report', async t => {
  const root = await fixture(t, largeSource);

  await assert.rejects(
    recoverEmptyReport([root], config),
    /eligible files/,
  );
});

test('finder honors dependency directory exclusions', async t => {
  const root = await fixture(t);
  const dependencies = join(root, 'node_modules');

  await mkdir(dependencies);
  await writeFile(
    join(dependencies, 'example.ts'),
    largeSource,
  );

  const files = await discoverEligibleFiles([root], config);

  assert.equal(files.length, 0);
});
