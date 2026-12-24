import assert from "node:assert/strict";
import test from "node:test";

import { execFileSync } from "node:child_process";

import {
  mkdtempSync,
  rmSync,
  writeFileSync,
} from "node:fs";

import { tmpdir } from "node:os";
import { join } from "node:path";

import {
  resolveComplexityReference,
  readReferenceSource,
} from "../tools/complexity-reference.mjs";

function repository(callback) {
  const root = mkdtempSync(
    join(tmpdir(), "rod-reference-"),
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
      "export const value = 1;\n",
    );

    git("add", ".");
    git("commit", "-qm", "initial");

    const base = git("rev-parse", "HEAD");

    writeFileSync(
      join(root, "source.ts"),
      "export const value = 2;\n",
    );

    git("add", ".");
    git("commit", "-qm", "second");

    callback({ root, git, base });
  } finally {
    rmSync(root, {
      recursive: true,
      force: true,
    });
  }
}

test("reference resolves to an immutable commit", () => {
  repository(({ root, base }) => {
    const reference = resolveComplexityReference(
      root,
      "HEAD~1",
    );

    assert.equal(reference.base, base);
  });
});

test("source is read from Git rather than disk", () => {
  repository(({ root, base }) => {
    const reference = resolveComplexityReference(
      root,
      base,
    );

    assert.equal(
      readReferenceSource(reference, "source.ts"),
      "export const value = 1;\n",
    );
  });
});

test("missing source returns null", () => {
  repository(({ root, base }) => {
    const reference = resolveComplexityReference(
      root,
      base,
    );

    assert.equal(
      readReferenceSource(reference, "missing.ts"),
      null,
    );
  });
});

test("invalid reference is rejected", () => {
  repository(({ root }) => {
    assert.throws(() =>
      resolveComplexityReference(
        root,
        "nonexistent-reference",
      ),
    );
  });
});

test("option injection is rejected", () => {
  repository(({ root }) => {
    assert.throws(() =>
      resolveComplexityReference(root, "--help"),
    );
  });
});

test("source traversal is rejected", () => {
  repository(({ root, base }) => {
    const reference = resolveComplexityReference(
      root,
      base,
    );

    assert.throws(() =>
      readReferenceSource(
        reference,
        "../source.ts",
      ),
    );
  });
});

test("divergent reference is rejected", () => {
  repository(({ root, git, base }) => {
    git("checkout", "-qb", "other", base);
    git("commit", "--allow-empty", "-qm", "other");
    git("checkout", "-q", "main");

    assert.throws(
      () =>
        resolveComplexityReference(
          root,
          "other",
        ),
      /ancestor/,
    );
  });
});
