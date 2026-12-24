import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, writeFileSync, rmSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";

const cli = fileURLToPath(new URL("../bin/rod-standards.mjs", import.meta.url));

function fixture(run) {
  const dir = mkdtempSync(join(tmpdir(), "rod-standards-"));

  try {
    run(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

function execute(dir, ...args) {
  return spawnSync(process.execPath, [cli, dir, ...args], { encoding: "utf8" });
}

const oversized = `
function calculate() {
  let count = 0;
  ${"count++;\n".repeat(170)}
  return count;
}
`;

test("valid source exits successfully", () => {
  fixture((dir) => {
    writeFileSync(join(dir, "valid.ts"), "export const x = 1;");

    const result = execute(dir, "--json");
    const report = JSON.parse(result.stdout);

    assert.equal(result.status, 0);
    assert.equal(report.ok, true);
    assert.equal(report.summary.scannedFiles, 1);
  });
});

test("budget warnings produce diagnostics and exit 0", () => {
  fixture((dir) => {
    writeFileSync(join(dir, "oversized.ts"), oversized);

    const result = execute(dir, "--json");
    const report = JSON.parse(result.stdout);

    assert.equal(result.status, 0);
    assert.equal(report.ok, true);
    assert.equal(report.violations[0].severity, "warning");
    assert.equal(report.summary.violations, 1);
    assert.equal(report.violations[0].limit, 150);
    assert.equal(report.violations[0].name, "calculate");
  });
});

test("report-only preserves violations without failing", () => {
  fixture((dir) => {
    writeFileSync(join(dir, "oversized.ts"), oversized);

    const result = execute(dir, "--json", "--report-only");

    assert.equal(result.status, 0);
    assert.equal(JSON.parse(result.stdout).ok, true);
  });
});

test("generated files and dependency directories are ignored", () => {
  fixture((dir) => {
    mkdirSync(join(dir, "node_modules"));

    writeFileSync(join(dir, "node_modules", "dependency.ts"), oversized);

    writeFileSync(join(dir, "schema.generated.ts"), oversized);

    const result = execute(dir, "--json");

    assert.equal(result.status, 0);
    assert.equal(JSON.parse(result.stdout).summary.scannedFiles, 0);
  });
});

test("invalid syntax exits 2 even in report-only mode", () => {
  fixture((dir) => {
    writeFileSync(join(dir, "broken.ts"), "const = ;");

    const result = execute(dir, "--json", "--report-only");

    assert.equal(result.status, 2);
    assert.equal(JSON.parse(result.stdout).summary.errors, 1);
  });
});

test("blocking component violations exit 1", () => {
  fixture((dir) => {
    writeFileSync(
      join(dir, "components.tsx"),
      [
        "export const Button = () => <button />;",
        "export const Input = () => <input />;",
      ].join("\n"),
    );

    const result = execute(dir, "--json");
    const report = JSON.parse(result.stdout);

    assert.equal(result.status, 1);
    assert.equal(report.ok, false);
    assert.ok(report.violations.some((item) => item.severity === "error"));
  });
});

test("baseline comparison preserves advisory severity", () => {
  fixture((dir) => {
    const baseline = join(dir, "baseline.json");
    const file = join(dir, "example.ts");

    writeFileSync(file, "export const x = 1;");

    const initial = execute(dir, "--json", "--write-baseline", baseline);

    assert.equal(initial.status, 0);

    writeFileSync(file, oversized);

    const result = execute(dir, "--json", "--baseline", baseline);

    const report = JSON.parse(result.stdout);

    assert.equal(result.status, 0);
    assert.equal(report.ok, true);
    assert.equal(report.violations.length, 1);
    assert.equal(report.violations[0].severity, "warning");
  });
});
