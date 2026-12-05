import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  createBaseline,
  compareBaseline,
} from '../architecture/baseline.mjs';

const violation = {
  rule: 'architecture/function-budget',
  file: 'src/Button.tsx',
  kind: 'component',
  name: 'Button',
  line: 10,
  lines: 180,
  limit: 150,
};

const report = (...violations) => ({
  violations,
  errors: [],
});

test('existing violations are recognized', () => {
  const baseline = createBaseline(report(violation));
  const result = compareBaseline(report(violation), baseline);

  assert.equal(result.known.length, 1);
  assert.equal(result.introduced.length, 0);
});

test('moving code does not invalidate the baseline', () => {
  const baseline = createBaseline(report(violation));

  const result = compareBaseline(
    report({ ...violation, line: 100 }),
    baseline,
  );

  assert.equal(result.known.length, 1);
});

test('growing existing violations are rejected', () => {
  const baseline = createBaseline(report(violation));

  const result = compareBaseline(
    report({ ...violation, lines: 181 }),
    baseline,
  );

  assert.equal(result.introduced.length, 1);
});

test('reducing existing violations is allowed', () => {
  const baseline = createBaseline(report(violation));

  const result = compareBaseline(
    report({ ...violation, lines: 160 }),
    baseline,
  );

  assert.equal(result.known.length, 1);
});

test('new violations are rejected', () => {
  const baseline = createBaseline(report(violation));

  const result = compareBaseline(
    report(
      violation,
      { ...violation, name: 'Input' },
    ),
    baseline,
  );

  assert.equal(result.introduced.length, 1);
});

test('fixed violations are reported as resolved', () => {
  const baseline = createBaseline(report(violation));
  const result = compareBaseline(report(), baseline);

  assert.equal(result.resolved.length, 1);
});

test('duplicate fingerprints cannot hide extra violations', () => {
  const baseline = createBaseline(report(violation));

  const result = compareBaseline(
    report(violation, violation),
    baseline,
  );

  assert.equal(result.known.length, 1);
  assert.equal(result.introduced.length, 1);
});

test('incomplete audits cannot create baselines', () => {
  assert.throws(() =>
    createBaseline({
      violations: [],
      errors: [{ message: 'Invalid syntax' }],
    })
  );
});
