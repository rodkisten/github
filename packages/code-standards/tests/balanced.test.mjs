import assert from "node:assert/strict";
import { mkdtemp, readFile, rm, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test } from "node:test";

import { audit } from "../architecture/audit.mjs";
import { inspectFunctionBudgets } from "../architecture/function-budget.mjs";

function makeFunction(lines) {
  const statements = Array.from(
    { length: lines },
    (_, index) => `  value += ${index};`,
  );

  return [
    "function calculate() {",
    "  let value = 0;",
    ...statements,
    "  return value;",
    "}",
  ].join("\n");
}

test("Balanced accepts ordinary functions above the old budget", () => {
  const result = inspectFunctionBudgets("example.ts", makeFunction(100));

  assert.deepEqual(result, []);
});

test("Balanced reports functions exceeding 150 lines", () => {
  const result = inspectFunctionBudgets("example.ts", makeFunction(180));

  assert.equal(result.length, 1);
  assert.equal(result[0].limit, 150);
});

test("Balanced excludes test function size", () => {
  for (const filename of [
    "example.test.ts",
    "example.spec.ts",
    "src/__tests__/example.ts",
    "src/fixtures/example.ts",
  ]) {
    assert.deepEqual(inspectFunctionBudgets(filename, makeFunction(500)), []);
  }
});

test("Balanced function warnings do not fail architecture audit", async () => {
  const directory = await mkdtemp(join(tmpdir(), "rod-balanced-"));

  try {
    const file = join(directory, "example.ts");

    await writeFile(file, makeFunction(180));

    const result = await audit([file]);

    assert.equal(result.summary.scannedFiles, 1);
    assert.equal(result.ok, true);
    assert.equal(result.errors.length, 0);

    const violation = result.violations.find(
      (item) => item.rule === "architecture/function-budget",
    );

    assert.ok(violation);
    assert.equal(violation.severity, "warning");
  } finally {
    await rm(directory, {
      recursive: true,
      force: true,
    });
  }
});

test("Balanced preserves correctness gates", async () => {
  const config = JSON.parse(
    await readFile(new URL("../oxlint/base.json", import.meta.url), "utf8"),
  );

  assert.equal(config.categories.correctness, "error");
  assert.equal(config.rules["typescript/no-explicit-any"], "error");

  assert.equal(config.rules["eslint/max-lines-per-function"][0], "warn");
  assert.equal(config.rules["eslint/max-lines-per-function"][1].max, 150);
});
