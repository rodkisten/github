import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const cli = fileURLToPath(new URL("../bin/rod-standards.mjs", import.meta.url));

function fixture(t) {
  const cwd = mkdtempSync(join(tmpdir(), "rod-baseline-"));

  t.after(() =>
    rmSync(cwd, {
      recursive: true,
      force: true,
    }),
  );

  return {
    cwd,

    write(lines) {
      writeFileSync(
        join(cwd, "example.ts"),
        `function example() {\n${Array.from(
          { length: lines },
          (_, index) => `  const value${index} = ${index};`,
        ).join("\n")}\n}\n`,
      );
    },

    run(...args) {
      return spawnSync(process.execPath, [cli, "--json", ...args], {
        cwd,
        encoding: "utf8",
      });
    },

    baseline() {
      return readFileSync(join(cwd, "baseline.json"), "utf8");
    },
  };
}

test("baseline creation and comparison work through CLI", (t) => {
  const project = fixture(t);
  project.write(190);

  const created = project.run("--write-baseline", "baseline.json");
  assert.equal(created.status, 0, created.stderr);

  const checked = project.run("--baseline", "baseline.json");
  assert.equal(checked.status, 0, checked.stderr);

  assert.equal(JSON.parse(checked.stdout).baseline.known, 1);
});

test("baseline tightening reports advisory regressions", (t) => {
  const project = fixture(t);

  project.write(200);
  assert.equal(project.run("--write-baseline", "baseline.json").status, 0);

  project.write(180);

  const updated = project.run("--update-baseline", "baseline.json");

  assert.equal(updated.status, 0, updated.stderr);

  project.write(190);

  const checked = project.run("--baseline", "baseline.json");

  const report = JSON.parse(checked.stdout);

  assert.equal(checked.status, 0, checked.stderr);
  assert.equal(report.ok, true);
  assert.equal(report.baseline.introduced, 1);
  assert.equal(report.baseline.worsened, 1);
  assert.equal(report.violations[0].severity, "warning");
});

test("baseline cannot grow to accept new debt", (t) => {
  const project = fixture(t);

  project.write(180);
  assert.equal(project.run("--write-baseline", "baseline.json").status, 0);

  const before = project.baseline();

  project.write(200);

  assert.notEqual(project.run("--update-baseline", "baseline.json").status, 0);

  assert.equal(project.baseline(), before);
});

test("partial scans cannot tighten a baseline", (t) => {
  const project = fixture(t);

  project.write(180);

  assert.equal(project.run("--write-baseline", "baseline.json").status, 0);

  assert.notEqual(
    project.run("example.ts", "--update-baseline", "baseline.json").status,
    0,
  );
});

test("blocking baseline regressions still fail", (t) => {
  const project = fixture(t);

  writeFileSync(
    join(project.cwd, "components.tsx"),
    "export const Button = () => <button />;",
  );

  const created = project.run("--write-baseline", "baseline.json");

  assert.equal(created.status, 0, created.stderr);

  writeFileSync(
    join(project.cwd, "components.tsx"),
    [
      "export const Button = () => <button />;",
      "export const Input = () => <input />;",
    ].join("\n"),
  );

  const checked = project.run("--baseline", "baseline.json");

  const report = JSON.parse(checked.stdout);

  assert.equal(checked.status, 1, checked.stderr);
  assert.equal(report.ok, false);
  assert.ok(report.violations.some((item) => item.severity === "error"));

  const before = project.baseline();

  const updated = project.run("--update-baseline", "baseline.json");

  assert.notEqual(updated.status, 0);
  assert.equal(project.baseline(), before);
});
