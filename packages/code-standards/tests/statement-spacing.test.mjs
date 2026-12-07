import { test } from "node:test";
import assert from "node:assert/strict";
import { spaceStatements } from "../tools/statement-spacing.mjs";

test("groups declarations without merging or reordering", () => {
  const input = "const a = 1;\n\nconst b = 2;\nlet c = 3;\nif (c) c++;\n";
  const expected = "const a = 1;\nconst b = 2;\n\nlet c = 3;\n\nif (c) c++;\n";
  assert.equal(spaceStatements("test.ts", input), expected);
  assert.equal(spaceStatements("test.ts", expected), expected);
});

test("preserves comments and inline statements", () => {
  const input = "const a = 1; // comment\nconst b = 2; const c = 3;\n";
  assert.equal(spaceStatements("test.ts", input), input);
});
