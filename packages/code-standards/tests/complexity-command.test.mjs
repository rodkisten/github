import assert from "node:assert/strict";
import test from "node:test";

import { execFileSync, spawnSync } from "node:child_process";

import { mkdtempSync, writeFileSync, rmSync } from "node:fs";

import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

import { parseComplexityArgs } from "../tools/complexity-command.mjs";

const cli = fileURLToPath(new URL("../bin/rod-standards.mjs", import.meta.url));

function source(complexity) {
  return [
    "export function handle(x: number) {",
    ...Array.from(
      { length: complexity - 1 },
      (_, index) => `if (x === ${index}) return ${index};`,
    ),
    "return -1;",
    "}",
  ].join("\n");
}

function repository(callback) {
  const root = mkdtempSync(join(tmpdir(), "rod-ratchet-cli-"));

  function git(...args) {
    return execFileSync("git", args, {
      cwd: root,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    }).trim();
  }

  function write(complexity) {
    writeFileSync(join(root, "source.ts"), source(complexity));
  }

  function run(...args) {
    return spawnSync(process.execPath, [cli, "lint", ...args], {
      cwd: root,
      encoding: "utf8",
      maxBuffer: 8 * 1024 * 1024,
    });
  }

  try {
    git("init", "-q", "-b", "main");
    git("config", "user.name", "Ratchet Test");
    git("config", "user.email", "test@example.com");
    git("config", "commit.gpgsign", "false");

    write(30);

    git("add", ".");
    git("commit", "-qm", "initial");

    callback({ root, git, write, run });
  } finally {
    rmSync(root, {
      recursive: true,
      force: true,
    });
  }
}

test("ratchet accepts explicit reference", () => {
  assert.deepEqual(
    parseComplexityArgs(["--ratchet-ref", "origin/main", "--json"]),
    {
      ref: "origin/main",
      json: true,
    },
  );
});

test("ratchet rejects baseline mutations", () => {
  assert.throws(() =>
    parseComplexityArgs(["--ratchet-ref", "HEAD", "--update-baseline"]),
  );
});

test("ratchet rejects autofix combinations", () => {
  assert.throws(() => parseComplexityArgs(["--ratchet-ref", "HEAD", "--fix"]));
});

test("ratchet rejects missing reference", () => {
  assert.throws(() => parseComplexityArgs(["--ratchet-ref"]));
});

test("CLI returns zero for improved debt", () => {
  repository(({ write, run }) => {
    write(25);

    const result = run("--ratchet-ref", "HEAD", "--json");

    assert.equal(result.status, 0, result.stderr);

    const report = JSON.parse(result.stdout);

    assert.equal(report.ok, true);
    assert.equal(report.summary.improved, 1);
    assert.equal(report.mode, "supplemental");
  });
});

test("CLI returns one for regressions", () => {
  repository(({ write, run }) => {
    write(31);

    const result = run("--ratchet-ref", "HEAD", "--json");

    assert.equal(result.status, 1, result.stderr);

    const report = JSON.parse(result.stdout);

    assert.equal(report.ok, false);
    assert.equal(report.summary.regressions, 1);
  });
});

test("CLI returns two for invalid references", () => {
  repository(({ run }) => {
    const result = run("--ratchet-ref", "invalid-reference");

    assert.equal(result.status, 2);
  });
});

test("CLI human report is compact", () => {
  repository(({ write, run }) => {
    write(25);

    const result = run("--ratchet-ref", "HEAD");

    assert.equal(result.status, 0, result.stderr);

    assert.match(result.stdout, /Ratchet: PASS/);

    assert.ok(result.stdout.trim().split("\n").length <= 8);
  });
});

test("native lint still rejects functional errors", () => {
  repository(({ root, run }) => {
    writeFileSync(
      join(root, ".oxlintrc.json"),
      JSON.stringify({
        categories: { correctness: "off" },
        rules: {
          "typescript/no-explicit-any": "error",
        },
      }),
    );

    writeFileSync(
      join(root, "functional.ts"),
      "export const value: any = 1;\n",
    );

    const result = run("--full", "--json");

    assert.equal(result.status, 1, result.stderr);

    const report = JSON.parse(result.stdout);

    assert.equal(report.ok, false);

    assert.ok(
      report.diagnostics.some(
        (item) => item.code === "typescript(no-explicit-any)",
      ),
    );
  });
});

test("native lint help exposes ratchet", () => {
  repository(({ run }) => {
    const result = run("--help");

    assert.equal(result.status, 0);

    assert.match(result.stdout, /--ratchet-ref/);
  });
});
