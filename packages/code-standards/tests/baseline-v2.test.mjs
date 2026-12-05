import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  createBaseline,
  compareBaseline,
} from '../architecture/baseline.mjs';

import {
  createScope,
} from '../architecture/baseline-scope.mjs';

const ast = createScope(['.'], ['ast']);

const full = createScope(
  ['.'],
  ['ast', 'dependency-cruiser', 'jscpd'],
);

function report(scope, lines = 160) {
  return {
    scope,
    errors: [],
    violations: [{
      rule: 'architecture/function-budget',
      file: 'src/Widget.tsx',
      kind: 'component',
      name: 'Widget',
      lines,
    }],
  };
}

test('baseline v2 records scanner scope', () => {
  const baseline = createBaseline(report(full));

  assert.equal(baseline.schemaVersion, 2);
  assert.deepEqual(baseline.scope, full);
});

test('baseline rejects missing scanners', () => {
  const baseline = createBaseline(report(full));

  assert.throws(
    () => compareBaseline(report(ast), baseline),
    /scope mismatch/,
  );
});

test('baseline rejects a different directory scope', () => {
  const baseline = createBaseline(report(ast));

  const partial = createScope(['src'], ['ast']);

  assert.throws(
    () => compareBaseline(report(partial), baseline),
    /scope mismatch/,
  );
});

test('equivalent scope paths are normalized', () => {
  assert.deepEqual(
    createScope(['.', './'], ['ast', 'ast']),
    ast,
  );
});

test('worsened debt is not reported as resolved', () => {
  const baseline = createBaseline(report(full, 160));

  const result = compareBaseline(
    report(full, 180),
    baseline,
  );

  assert.equal(result.introduced.length, 1);
  assert.equal(result.worsened.length, 1);
  assert.equal(result.resolved.length, 0);

  assert.equal(
    result.worsened[0].previousMagnitude,
    160,
  );

  assert.equal(
    result.worsened[0].currentMagnitude,
    180,
  );
});

test('improvements remain compatible with baseline', () => {
  const baseline = createBaseline(report(full, 180));

  const result = compareBaseline(
    report(full, 160),
    baseline,
  );

  assert.equal(result.known.length, 1);
  assert.equal(result.introduced.length, 0);
  assert.equal(result.worsened.length, 0);
});

test('legacy baseline supports repository AST audits', () => {
  const legacyReport = report(undefined);
  const baseline = createBaseline(legacyReport);

  assert.equal(baseline.schemaVersion, 1);

  assert.equal(
    compareBaseline(report(ast), baseline).known.length,
    1,
  );

  assert.throws(
    () => compareBaseline(report(full), baseline),
    /Legacy baseline/,
  );
});

test('invalid baseline magnitudes are rejected', () => {
  const baseline = createBaseline(report(ast));

  baseline.violations[0].magnitude = -1;

  assert.throws(
    () => compareBaseline(report(ast), baseline),
    /Invalid baseline violation/,
  );
});
