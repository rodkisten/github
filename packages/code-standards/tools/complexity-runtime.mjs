import { spawnSync } from "node:child_process";
import {
  lstatSync,
  readFileSync,
} from "node:fs";
import { join } from "node:path";

import {
  resolveComplexityReference,
  readReferenceSource,
} from "./complexity-reference.mjs";

import {
  scanComplexitySources,
} from "./complexity-scan.mjs";

import {
  compareComplexityReports,
} from "./complexity-report.mjs";

function git(root, args) {
  const result = spawnSync("git", args, {
    cwd: root,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
  });

  if (result.error) throw result.error;

  if (result.status !== 0) {
    throw new Error(
      `Git operation failed: ${args[0]}`,
    );
  }

  return result.stdout;
}

function paths(output) {
  return output.split("\0").filter(Boolean);
}

function isSource(filename) {
  return (
    /\.[cm]?[jt]sx?$/.test(filename) &&
    !/\.d\.[cm]?ts$/.test(filename) &&
    !/\.(test|spec)\.[cm]?[jt]sx?$/.test(filename) &&
    !/(^|\/)(__tests__|fixtures|__snapshots__|node_modules|dist|coverage|generated)(\/|$)/.test(filename)
  );
}

export function compareGitComplexity(
  root,
  ref,
  { limit = 20 } = {},
) {
  const reference = resolveComplexityReference(
    root,
    ref,
  );

  const repository = reference.repository;

  const previousPaths = new Set(paths(
    git(repository, [
      "ls-tree",
      "-r",
      "--name-only",
      "-z",
      reference.base,
    ]),
  ));

  const currentPaths = new Set(paths(
    git(repository, [
      "ls-files",
      "-z",
      "--cached",
      "--others",
      "--exclude-standard",
    ]),
  ));

  const changed = new Set([
    ...paths(git(repository, [
      "diff",
      "--no-renames",
      "--name-only",
      "-z",
      reference.base,
      "--",
    ])),
    ...paths(git(repository, [
      "ls-files",
      "--others",
      "--exclude-standard",
      "-z",
    ])),
  ]);

  const before = new Map();
  const after = new Map();

  for (const filename of changed) {
    if (!isSource(filename)) continue;

    if (previousPaths.has(filename)) {
      const source = readReferenceSource(
        reference,
        filename,
      );

      if (source === null) {
        throw new Error("Missing reference source");
      }

      before.set(filename, source);
    }

    if (currentPaths.has(filename)) {
      const target = join(repository, filename);

      let stat;

      try {
        stat = lstatSync(target);
      } catch (error) {
        if (error.code === "ENOENT") continue;
        throw error;
      }

      if (!stat.isFile()) {
        throw new Error(
          `Unsupported source type: ${filename}`,
        );
      }

      after.set(
        filename,
        readFileSync(target, "utf8"),
      );
    }
  }

  const previous = scanComplexitySources(
    before,
    { limit },
  );

  const current = scanComplexitySources(
    after,
    { limit },
  );

  const result = compareComplexityReports(
    previous,
    current,
    { limit },
  );

  return {
    ...result,
    base: reference.base,
    head: reference.head,
    files: {
      before: before.size,
      after: after.size,
    },
  };
}
