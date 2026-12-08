import { describe, expect, it } from 'vitest';
import { selectAllowedFormatting, selectSafeFormatting } from '../src/format/scoped.js';
describe('diff formatting guard', () => {
  it('preserves unchanged lines', () => {
    const original = 'untouched   \nchanged  \nother  \n';
    const formatted = 'untouched\nchanged\nother\n';
    const result = selectAllowedFormatting(original, formatted, [[2, 2]]);
    expect(result.content).toBe('untouched   \nchanged\nother  \n');
    expect(result.applied).toBe(1);
    expect(result.ignored).toBe(2);
  });
  it('keeps structural replacements atomic', () => {
    const original = 'const x = (\n  1);\n';
    const formatted = 'const x = 1;\n// done\n';
    expect(selectAllowedFormatting(original, formatted, [[1, 1]]).content).toBe(original);
  });
  it('rejects out-of-scope hunks', () => {
    const original = 'one\nbad  \n';
    expect(selectAllowedFormatting(original, 'one\nbad\n', [[1, 1]])).toEqual({
      content: original, applied: 0, ignored: 1,
    });
  });
  it('permits formatting an entirely changed file', () => {
    expect(selectAllowedFormatting('one  \ntwo  \n', 'one\ntwo\n', [[1, 2]]).content)
      .toBe('one\ntwo\n');
  });
  it('supports an insertion at changed lines', () => {
    expect(selectAllowedFormatting('one\nthree\n', 'one\ntwo\nthree\n', [[2, 2]]).content)
      .toBe('one\ntwo\nthree\n');
  });
});

describe('safe JavaScript projection', () => {
  const before = 'function f() {\n  if (true) {\n    return 1;\n  }\n}\n';
  const after = 'function f() {\n  return 1;\n}\n';
  it('rejects separated structural hunks', () => {
    const original = 'if (x) {\n  work();\n}\n';
    const formatted = 'if (x)\n  work();\n';
    expect(selectSafeFormatting('fixture.mjs', original, formatted, [[1, 1]])).toEqual({ content: original, applied: 0, ignored: 2 });
  });
  it('permits a fully authorized projection', () => {
    expect(selectSafeFormatting('fixture.ts', before, after, [[1, 5]]).content).toBe(after);
  });
  it('preserves partial formatting for non-JS files', () => {
    expect(selectSafeFormatting('fixture.md', 'one  \nother  \n', 'one\nother\n', [[1, 1]]).applied).toBe(1);
  });
});
