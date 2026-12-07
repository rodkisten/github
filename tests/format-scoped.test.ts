import { describe, expect, it } from 'vitest';
import { selectAllowedFormatting } from '../src/format/scoped.js';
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
