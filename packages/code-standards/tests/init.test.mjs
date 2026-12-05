import test from 'node:test';
import assert from 'node:assert/strict';
import {
  mkdtemp,
  writeFile,
  readFile,
  readdir,
  rm,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { detectPreset } from '../init/detect.mjs';
import { initialize } from '../init/apply.mjs';

async function fixture(t, manifest = {}) {
  const root = await mkdtemp(join(tmpdir(), 'rod-init-'));

  t.after(() => rm(root, { recursive: true, force: true }));

  await writeFile(
    join(root, 'package.json'),
    JSON.stringify({ name: 'fixture', ...manifest }),
  );

  return root;
}

test('detects React', () => {
  assert.equal(
    detectPreset({ dependencies: { react: '19' } }),
    'react',
  );
});

test('detects Cloudflare Workers', () => {
  assert.equal(
    detectPreset({ devDependencies: { wrangler: '4' } }),
    'worker',
  );
});

test('detects Node', () => {
  assert.equal(
    detectPreset({ engines: { node: '>=24' } }),
    'node',
  );
});

test('defaults to base', () => {
  assert.equal(detectPreset({}), 'base');
});

test('dry-run does not write files', async t => {
  const root = await fixture(t);
  const report = await initialize(root, { dryRun: true });

  assert.ok(report.changes.length);
  assert.deepEqual(await readdir(root), ['package.json']);
});

test('initialization is idempotent', async t => {
  const root = await fixture(t);

  await initialize(root);

  const report = await initialize(root);
  assert.deepEqual(report.changes, []);
});

test('preserves existing scripts and configuration', async t => {
  const root = await fixture(t, {
    scripts: { 'quality:check': 'custom-command' },
  });

  await writeFile(join(root, '.oxlintrc.json'), '{}');

  await initialize(root);

  const pkg = JSON.parse(
    await readFile(join(root, 'package.json'), 'utf8'),
  );

  assert.equal(pkg.scripts['quality:check'], 'custom-command');
  assert.equal(
    await readFile(join(root, '.oxlintrc.json'), 'utf8'),
    '{}',
  );
});

test('supports explicit preset selection', async t => {
  const root = await fixture(t);
  const report = await initialize(root, { preset: 'library' });

  assert.equal(report.preset, 'library');
});

test('rejects unknown presets', async t => {
  const root = await fixture(t);

  await assert.rejects(
    initialize(root, { preset: 'invalid' }),
    /Unknown preset/,
  );
});
