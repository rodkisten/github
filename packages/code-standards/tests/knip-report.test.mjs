import test from 'node:test';
import assert from 'node:assert/strict';

import { normalizeKnip } from '../architecture/knip-report.mjs';

test('empty Knip report is valid', () => {
  assert.deepEqual(normalizeKnip({ issues: [] }), []);
});

test('unused dependencies become diagnostics', () => {
  const [issue] = normalizeKnip({
    issues: [{
      file: 'package.json',
      dependencies: [{
        name: 'lodash',
        line: 12,
        col: 5,
      }],
    }],
  });

  assert.equal(issue.rule, 'knip/unused-dependency');
  assert.equal(issue.name, 'lodash');
  assert.equal(issue.line, 12);
  assert.equal(issue.column, 5);
  assert.equal(issue.severity, 'error');
});

test('unused exports preserve source locations', () => {
  const [issue] = normalizeKnip({
    issues: [{
      file: 'src/utils.ts',
      exports: [{ name: 'legacyHelper', line: 42 }],
    }],
  });

  assert.equal(issue.rule, 'knip/unused-export');
  assert.equal(issue.file, 'src/utils.ts');
  assert.equal(issue.line, 42);
});

test('empty categories are ignored', () => {
  assert.deepEqual(normalizeKnip({
    issues: [{
      file: 'src/index.ts',
      dependencies: [],
      exports: [],
      types: [],
    }],
  }), []);
});

test('invalid reports fail explicitly', () => {
  assert.throws(
    () => normalizeKnip({}),
    /Invalid Knip report/,
  );
});

test('unknown nonempty categories cannot hide findings', () => {
  assert.throws(
    () => normalizeKnip({
      issues: [{
        file: 'src/index.ts',
        unknown: [{ name: 'example' }],
      }],
    }),
    /Unsupported Knip category/,
  );
});
