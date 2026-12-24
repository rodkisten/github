import test from "node:test";
import assert from "node:assert/strict";
import { mkdtemp, readFile, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { saveBaseline, tightenBaseline } from "../architecture/baseline.mjs";

function report(violations = [], errors = []) {
  return { violations, errors };
}

function diagnostic(rule, severity = "error") {
  return {
    rule,
    severity,
    file: "src/example.ts",
    kind: "function",
    name: "example",
    lines: 180,
  };
}

async function withBaseline(run) {
  const directory = await mkdtemp(join(tmpdir(), "rod-effective-policy-"));

  try {
    const path = join(directory, "baseline.json");
    await saveBaseline(path, report());
    await run(path);
  } finally {
    await rm(directory, { recursive: true, force: true });
  }
}

test("new size warnings cannot grow baseline debt", async () => {
  await withBaseline(async (path) => {
    const before = await readFile(path, "utf8");

    const next = report([
      diagnostic("architecture/function-budget", "warning"),
      diagnostic("architecture/file-budget", "warn"),
    ]);

    await assert.rejects(tightenBaseline(path, next), /new violations/);

    assert.equal(await readFile(path, "utf8"), before);
  });
});

test("size diagnostics explicitly marked error remain blocking", async () => {
  await withBaseline(async (path) => {
    const before = await readFile(path, "utf8");

    await assert.rejects(
      tightenBaseline(path, report([diagnostic("architecture/function-budget")])),
      /new violations/,
    );

    assert.equal(await readFile(path, "utf8"), before);
  });
});

test("non-size violations remain blocking", async () => {
  for (const rule of [
    "architecture/duplicate-code",
    "dependency/no-unresolved",
    "dependency/no-relative-cross-workspace",
    "workflow/reuse-centralized-setup",
    "architecture/complexity",
  ]) {
    await withBaseline(async (path) => {
      const before = await readFile(path, "utf8");

      await assert.rejects(
        tightenBaseline(
          path,
          report([diagnostic("architecture/function-budget", "warning"), diagnostic(rule)]),
        ),
        /new violations/,
      );

      assert.equal(await readFile(path, "utf8"), before);
    });
  }
});

test("scanner failures remain blocking", async () => {
  await withBaseline(async (path) => {
    const before = await readFile(path, "utf8");

    await assert.rejects(
      tightenBaseline(path, report([], [{ message: "scanner failure" }])),
      /incomplete audit/,
    );

    assert.equal(await readFile(path, "utf8"), before);
  });
});

test("central lint preset enforces complexity but not size", async () => {
  const config = JSON.parse(
    await readFile(new URL("../oxlint/base.json", import.meta.url), "utf8"),
  );

  assert.equal(config.rules["eslint/complexity"][0], "error");
  assert.equal(config.rules["eslint/max-lines"][0], "warn");
  assert.equal(config.rules["eslint/max-lines-per-function"][0], "warn");
});
