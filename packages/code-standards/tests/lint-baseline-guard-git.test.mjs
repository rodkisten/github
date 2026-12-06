import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync, execFileSync } from 'node:child_process';
import {
  mkdtempSync,
  mkdirSync,
  writeFileSync,
  rmSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

const cli = fileURLToPath(
  new URL('../bin/rod-standards.mjs', import.meta.url),
);

const a = 'a'.repeat(64);
const b = 'b'.repeat(64);

function fixture(t, initial = { [a]: 2 }) {
  const root = mkdtempSync(join(tmpdir(), 'rod-baseline-'));
  const cwd = join(root, 'packages', 'app');

  t.after(() => rmSync(root, {
    recursive: true,
    force: true,
  }));

  mkdirSync(cwd, { recursive: true });

  function git(...args) {
    return execFileSync('git', args, {
      cwd: root,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
    }).trim();
  }

  function write(entries) {
    writeFileSync(
      join(cwd, '.oxlint-baseline.json'),
      JSON.stringify({ schemaVersion: 1, entries }),
    );
  }

  git('init', '-q');
  git('config', 'user.name', 'Rod Standards Test');
  git('config', 'user.email', 'test@example.invalid');
  git('config', 'commit.gpgsign', 'false');

  write(initial);

  git('add', '.');
  git('commit', '-qm', 'Initial baseline');

  const sha = git('rev-parse', 'HEAD');

  function run(ref = sha) {
    return spawnSync(
      process.execPath,
      [cli, 'lint', '--guard-baseline', ref],
      { cwd, encoding: 'utf8' },
    );
  }

  return { cwd, write, run, sha };
}

test('guard accepts unchanged committed baseline', t => {
  const f = fixture(t);
  assert.equal(f.run().status, 0);
});

test('guard accepts reduced debt in a subdirectory', t => {
  const f = fixture(t);
  f.write({ [a]: 1 });
  assert.equal(f.run().status, 0);
});

test('guard rejects increased occurrence count', t => {
  const f = fixture(t);
  f.write({ [a]: 3 });

  const result = f.run();

  assert.equal(result.status, 1);
  assert.match(result.stdout, /1 added/);
});

test('guard rejects replacing existing fingerprints', t => {
  const f = fixture(t);
  f.write({ [b]: 2 });
  assert.equal(f.run().status, 1);
});

test('guard rejects malformed current baseline', t => {
  const f = fixture(t);

  writeFileSync(
    join(f.cwd, '.oxlint-baseline.json'),
    '{broken',
  );

  assert.equal(f.run().status, 2);
});

test('guard rejects malformed historical baseline', t => {
  const f = fixture(t, { invalid: 2 });
  f.write({});
  assert.equal(f.run().status, 2);
});

test('guard rejects invalid Git reference', t => {
  const f = fixture(t);
  assert.equal(f.run('nonexistent-reference').status, 2);
});

test('guard rejects option injection', t => {
  const f = fixture(t);
  assert.equal(f.run('--help').status, 2);
});

test('guard permits complete baseline removal', t => {
  const f = fixture(t);

  rmSync(join(f.cwd, '.oxlint-baseline.json'));

  assert.equal(f.run().status, 0);
});
