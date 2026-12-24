import assert from "node:assert/strict";
import test from "node:test";
import { execFileSync } from "node:child_process";

import {
  mkdtempSync,
  writeFileSync,
  rmSync,
} from "node:fs";

import { tmpdir } from "node:os";
import { join } from "node:path";

import {
  compareGitComplexity,
} from "../tools/complexity-runtime.mjs";

import {
  scanComplexitySources,
} from "../tools/complexity-scan.mjs";

function source(complexity) {
  return [
    "export function handle(x: number) {",
    ...Array.from(
      { length: complexity - 1 },
      (_, i) => `if (x === ${i}) return ${i};`,
    ),
    "return -1;",
    "}",
  ].join("\n");
}

function repository(callback) {
  const root = mkdtempSync(
    join(tmpdir(), "rod-runtime-test-"),
  );

  function git(...args) {
    return execFileSync("git", args, {
      cwd: root,
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    }).trim();
  }

  try {
    git("init", "-q", "-b", "main");
    git("config", "user.name", "Ratchet Test");
    git("config", "user.email", "test@example.com");
    git("config", "commit.gpgsign", "false");

    writeFileSync(
      join(root, "source.ts"),
      source(30),
    );

    git("add", ".");
    git("commit", "-qm", "initial");

    callback(root, git);
  } finally {
    rmSync(root, {
      recursive: true,
      force: true,
    });
  }
}

test("native scanner measures actual complexity", () => {
  const result = scanComplexitySources(
    new Map([["source.ts", source(30)]]),
  );

  assert.equal(result.diagnostics.length, 1);

  assert.match(
    result.diagnostics[0].message,
    /complexity of 30/,
  );
});

test("native scanner accepts an empty inventory", () => {
  const result = scanComplexitySources(new Map());

  assert.equal(result.diagnostics.length, 0);
});

test("source traversal fails closed", () => {
  assert.throws(() =>
    scanComplexitySources(
      new Map([["../source.ts", source(30)]]),
    ),
  );
});

test("unchanged repository passes", () => {
  repository((root) => {
    const result = compareGitComplexity(
      root,
      "HEAD",
    );

    assert.equal(result.ok, true);
  });
});

test("working tree improvement passes", () => {
  repository((root) => {
    writeFileSync(
      join(root, "source.ts"),
      source(25),
    );

    const result = compareGitComplexity(
      root,
      "HEAD",
    );

    assert.equal(result.ok, true);
    assert.equal(result.summary.improved, 1);
  });
});

test("working tree regression fails", () => {
  repository((root) => {
    writeFileSync(
      join(root, "source.ts"),
      source(31),
    );

    const result = compareGitComplexity(
      root,
      "HEAD",
    );

    assert.equal(result.ok, false);
    assert.equal(result.summary.regressions, 1);
  });
});

test("untracked complex source is rejected", () => {
  repository((root) => {
    writeFileSync(
      join(root, "new.ts"),
      source(25),
    );

    const result = compareGitComplexity(
      root,
      "HEAD",
    );

    assert.equal(result.ok, false);
  });
});

test("committed regression is rejected", () => {
  repository((root, git) => {
    const base = git("rev-parse", "HEAD");

    writeFileSync(
      join(root, "source.ts"),
      source(31),
    );

    git("add", ".");
    git("commit", "-qm", "regression");

    const result = compareGitComplexity(
      root,
      base,
    );

    assert.equal(result.ok, false);
  });
});

test("test sources retain their exemption", () => {
  repository((root) => {
    writeFileSync(
      join(root, "source.test.ts"),
      source(100),
    );

    const result = compareGitComplexity(
      root,
      "HEAD",
    );

    assert.equal(result.ok, true);
  });
});

test("deleted source cannot donate complexity", () => {
  repository((root) => {
    rmSync(join(root, "source.ts"));

    writeFileSync(
      join(root, "replacement.ts"),
      source(25),
    );

    const result = compareGitComplexity(
      root,
      "HEAD",
    );

    assert.equal(result.ok, false);
  });
});
