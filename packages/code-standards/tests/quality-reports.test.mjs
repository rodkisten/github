import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  normalizeDependencies,
  normalizeDuplicates,
} from '../architecture/quality-reports.mjs';

test('circular dependencies become architecture diagnostics', () => {
  const result = normalizeDependencies({
    summary: {
      violations: [{
        from: 'src/a.ts',
        to: 'src/b.ts',
        cycle: [
          { name: 'src/b.ts' },
          { name: 'src/a.ts' },
        ],
        rule: {
          name: 'no-circular',
          severity: 'error',
        },
      }],
    },
  });

  assert.equal(result.length, 1);
  assert.equal(result[0].rule, 'dependency/no-circular');
  assert.equal(result[0].file, 'src/a.ts');
  assert.equal(result[0].chain.length, 3);
});

test('dependency warnings are not promoted to errors', () => {
  assert.deepEqual(normalizeDependencies({
    summary: {
      violations: [{
        from: 'src/a.ts',
        to: 'src/b.ts',
        rule: {
          name: 'example',
          severity: 'warn',
        },
      }],
    },
  }), []);
});

test('duplicate code includes both source locations', () => {
  const result = normalizeDuplicates({
    duplicates: [{
      lines: 25,
      tokens: 100,
      firstFile: {
        name: 'src/a.ts',
        start: 10,
      },
      secondFile: {
        name: 'src/b.ts',
        start: 20,
      },
    }],
  });

  assert.equal(result[0].lines, 25);
  assert.equal(result[0].file, 'src/a.ts');
  assert.equal(result[0].relatedLocations[0].line, 20);
});

test('duplicate identity is independent of file ordering', () => {
  const firstFile = { name: 'src/a.ts', start: 10 };
  const secondFile = { name: 'src/b.ts', start: 20 };

  const forward = normalizeDuplicates({
    duplicates: [{
      firstFile,
      secondFile,
      lines: 25,
    }],
  });

  const reversed = normalizeDuplicates({
    duplicates: [{
      firstFile: secondFile,
      secondFile: firstFile,
      lines: 25,
    }],
  });

  assert.deepEqual(forward, reversed);
});

test('invalid reports fail instead of hiding violations', () => {
  assert.throws(() => normalizeDependencies({}));
  assert.throws(() => normalizeDuplicates({}));
});

test('workflow violations preserve action identity', () => {
  const [item] = normalizeDependencies({
    summary: {
      violations: [{
        from: '.github/workflows/ci.yml',
        to: 'pnpm/action-setup',
        rule: {
          name: 'reuse-centralized-setup',
          severity: 'error',
        },
      }],
    },
  });

  assert.equal(
    item.rule,
    'workflow/reuse-centralized-setup',
  );

  assert.equal(item.kind, 'workflow');
  assert.equal(item.name, 'pnpm/action-setup');
  assert.deepEqual(item.relatedFiles, []);
  assert.match(item.suggestion, /rodkisten\/github/);
});
