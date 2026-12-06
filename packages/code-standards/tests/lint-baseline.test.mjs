import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  fingerprint,
  countFingerprints,
  compareFingerprints,
  saveBaseline,
  readBaseline,
} from '../tools/lint-baseline.mjs';

test('counts repeated violations', () => {
  assert.deepEqual(
    countFingerprints(['a', 'a', 'b']),
    { a: 2, b: 1 },
  );
});

test('rejects additional occurrences of known debt', () => {
  const result = compareFingerprints(
    ['a', 'a', 'b'],
    { a: 1, b: 1 },
  );

  assert.deepEqual(result.known, [0, 2]);
  assert.deepEqual(result.introduced, [1]);
});

test('detects new violations and resolved debt', () => {
  const result = compareFingerprints(
    ['a', 'c'],
    { a: 1, b: 2 },
  );

  assert.deepEqual(result.introduced, [1]);
  assert.equal(result.resolved, 2);
});

test('fingerprints survive line movement', () => {
  const cwd = mkdtempSync(join(tmpdir(), 'rod-lint-'));

  try {
    const filename = 'example.ts';
    const file = join(cwd, filename);

    const diagnostic = {
      filename,
      code: 'test-rule',
      severity: 'error',
      message: 'Example violation',
      labels: [{ span: { offset: 0, length: 3 } }],
    };

    writeFileSync(file, 'foo');
    const before = fingerprint(diagnostic, cwd);

    writeFileSync(file, '\n\nfoo');
    diagnostic.labels[0].span.offset = 2;

    assert.equal(fingerprint(diagnostic, cwd), before);

    writeFileSync(file, '\n\nbar');

    assert.notEqual(fingerprint(diagnostic, cwd), before);
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});

test('baseline creation cannot overwrite existing debt', () => {
  const cwd = mkdtempSync(join(tmpdir(), 'rod-baseline-'));

  try {
    const path = join(cwd, 'baseline.json');
    const key = 'a'.repeat(64);

    saveBaseline(path, { [key]: 2 }, true);

    assert.deepEqual(readBaseline(path), { [key]: 2 });

    assert.throws(() => {
      saveBaseline(path, { [key]: 3 }, true);
    });

    saveBaseline(path, { [key]: 1 });

    assert.deepEqual(readBaseline(path), { [key]: 1 });
  } finally {
    rmSync(cwd, { recursive: true, force: true });
  }
});
