import { test } from "node:test";
import assert from "node:assert/strict";
import { applyMorph } from "../morph/engine.mjs";

test("keeps lexical scope", () => {
  const source = "function f(x) { const y = 1; if (x) { return y; } else { const y = 2; return y; } }";
  const result = applyMorph("fixture.js", source);
  assert.equal(result.edits.length, 1);
  const evaluate = code => new Function(code + "; return f")();
  for (const x of [true, false]) assert.equal(evaluate(source)(x), evaluate(result.output)(x));
});

test("evaluates redundant condition exactly once", () => {
  const source = "function f(check) { if (check()) return true; else return true; }";
  const result = applyMorph("fixture.js", source);
  let calls = 0;
  const f = new Function(result.output + "; return f")();
  assert.equal(f(() => ++calls), true);
  assert.equal(calls, 1);
});

test("preserves Unicode before and inside edits", () => {
  const source = 'const label = "🌻"; function f(x) { if (x === "é") return true; else return false; }';
  const result = applyMorph("fixture.js", source);
  assert.equal(result.output, 'const label = "🌻"; function f(x) { return !!(x === "é"); }');
});
