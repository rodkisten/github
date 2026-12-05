import { test } from 'node:test';
import assert from 'node:assert/strict';

import {
  createSourceContext,
} from '../architecture/source-context.mjs';

import {
  inspectFunctionBudgets,
} from '../architecture/function-budget.mjs';

import {
  inspectComponentExports,
} from '../architecture/component-exports.mjs';

test('comments and blank lines do not consume budgets', () => {
  const source = `
function example() {
  ${Array.from({ length: 100 }, () => '// comment').join('\n')}

  return 1;
}
`;

  assert.deepEqual(
    inspectFunctionBudgets('example.ts', source),
    [],
  );
});

test('multiline comments are excluded', () => {
  const source = `
function example() {
  /*
  ${Array.from({ length: 100 }, () => 'comment').join('\n')}
  */
  return 1;
}
`;

  assert.deepEqual(
    inspectFunctionBudgets('example.ts', source),
    [],
  );
});

test('comment markers inside strings remain code', () => {
  const source = 'const value = "// hello";';
  const context = createSourceContext('example.ts', source);

  assert.equal(context.countLines(0, source.length), 1);
});

test('source locations contain line and column', () => {
  const source = '\n  const value = 1;';
  const context = createSourceContext('example.ts', source);

  assert.deepEqual(context.location(3), {
    line: 2,
    column: 3,
    snippet: '  const value = 1;',
  });
});

test('multiple rules accept the same parsed context', () => {
  const source = `
export const Button = () => <button />;
export const Input = () => <input />;
`;

  const context = createSourceContext('example.tsx', source);

  assert.equal(
    inspectFunctionBudgets('example.tsx', source, context).length,
    0,
  );

  assert.equal(
    inspectComponentExports('example.tsx', source, context).length,
    1,
  );
});
