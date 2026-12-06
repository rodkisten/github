import { test } from 'node:test';
import assert from 'node:assert/strict';
import { compareBaselineGrowth } from '../tools/lint-baseline-guard.mjs';

const a = 'a'.repeat(64);
const b = 'b'.repeat(64);

test('accepts unchanged baseline', () => {
  assert.deepEqual(compareBaselineGrowth({ [a]: 2 }, { [a]: 2 }), []);
});

test('accepts reduced baseline', () => {
  assert.deepEqual(compareBaselineGrowth({ [a]: 2 }, { [a]: 1 }), []);
});

test('accepts removed debt', () => {
  assert.deepEqual(compareBaselineGrowth({ [a]: 2 }, {}), []);
});

test('rejects increased occurrence count', () => {
  assert.equal(
    compareBaselineGrowth({ [a]: 1 }, { [a]: 2 })[0].added,
    1,
  );
});

test('rejects replacing old debt with new debt', () => {
  const growth = compareBaselineGrowth({ [a]: 10 }, { [b]: 10 });

  assert.equal(growth.length, 1);
  assert.equal(growth[0].fingerprint, b);
  assert.equal(growth[0].added, 10);
});

test('rejects unapproved baseline creation', () => {
  assert.equal(compareBaselineGrowth({}, { [a]: 1 }).length, 1);
});
