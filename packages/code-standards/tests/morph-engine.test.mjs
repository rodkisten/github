import { test } from "node:test";
import assert from "node:assert/strict";
import { applyMorph } from "../morph/engine.mjs";

test("simplifies boolean returns and preserves truthiness", () => {
  const input = "function f(x) { if (x) return true; else return false; }";
  const result = applyMorph("fixture.js", input);
  assert.equal(result.edits.length, 1);
  assert.equal(result.output, "function f(x) { return !!(x); }");
  assert.equal(applyMorph("fixture.js", result.output).edits.length, 0);
  const before = new Function(input + "; return f")();
  const after = new Function(result.output + "; return f")();
  for (const value of [null, undefined, 0, 1, "", "x", {}, NaN]) {
    assert.equal(before(value), after(value));
  }
});

test("preserves comments and non-boolean branches", () => {
  for (const input of [
    "function f(x) { if (x) return true; else /* keep */ return false; }",
    "function f(x) { if (x) return 1; else return 0; }",
  ]) {
    assert.equal(applyMorph("fixture.js", input).output, input);
  }
});
