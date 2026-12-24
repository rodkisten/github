import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import {
  mkdtempSync,
  mkdirSync,
  writeFileSync,
  readFileSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import {
  dirname,
  join,
  resolve,
  relative,
} from "node:path";

import { resolveBinary } from "./resolve-binary.mjs";

function execute(binary, args, cwd, accepted = [0]) {
  const result = spawnSync(binary, args, {
    cwd,
    encoding: "utf8",
    maxBuffer: 64 * 1024 * 1024,
    env: {
      ...process.env,
      CI: "true",
      NO_COLOR: "1",
    },
  });

  if (result.error) throw result.error;

  if (
    result.signal ||
    !accepted.includes(result.status)
  ) {
    throw new Error(
      `${binary} failed: ${result.stderr.slice(-2000)}`,
    );
  }

  return result.stdout;
}

function safePath(root, filename) {
  if (
    typeof filename !== "string" ||
    !filename ||
    filename.includes("\\") ||
    filename.includes("\0")
  ) {
    throw new Error("Invalid source path");
  }

  const target = resolve(root, filename);

  if (relative(root, target) !== filename) {
    throw new Error("Noncanonical source path");
  }

  if (
    filename.startsWith("/") ||
    filename.split("/").includes("..")
  ) {
    throw new Error("Source path escapes scan root");
  }

  return target;
}

export function scanComplexitySources(
  sources,
  { limit = 20 } = {},
) {
  if (!(sources instanceof Map)) {
    throw new Error("Sources must be a Map");
  }

  if (!Number.isSafeInteger(limit) || limit < 1) {
    throw new Error("Invalid complexity limit");
  }

  const binary = resolveBinary("oxlint");

  const root = mkdtempSync(
    join(tmpdir(), "rod-ratchet-scan-"),
  );

  try {
    const policy = JSON.stringify({
      categories: { correctness: "off" },
      rules: {
        "eslint/complexity": ["error", limit],
      },
    });

    const policyDigest = createHash("sha256")
      .update(policy)
      .digest("hex");

    const config = join(root, ".oxlintrc.json");

    writeFileSync(config, policy);

    const oxlintVersion = execute(
      binary,
      ["--version"],
      root,
    ).trim();

    for (const [filename, source] of sources) {
      if (
        typeof source !== "string" ||
        !/\.[cm]?[jt]sx?$/.test(filename)
      ) {
        throw new Error("Unsupported source");
      }

      const target = safePath(root, filename);

      mkdirSync(dirname(target), {
        recursive: true,
      });

      writeFileSync(target, source);
    }

    const diagnostics = [];

    const filenames = [...sources.keys()];

    for (let i = 0; i < filenames.length; i += 100) {
      const batch = filenames.slice(i, i + 100);

      const output = execute(
        binary,
        [
          "--config",
          config,
          "--format",
          "json",
          "--no-ignore",
          ...batch.map((name) => `./${name}`),
        ],
        root,
        [0, 1],
      );

      const report = JSON.parse(output);

      if (!Array.isArray(report.diagnostics)) {
        throw new Error("Invalid native scan report");
      }

      for (const diagnostic of report.diagnostics) {
        if (diagnostic.code !== "eslint(complexity)") {
          if (diagnostic.severity === "error") {
            throw new Error(
              `Unexpected scan error: ${diagnostic.code}`,
            );
          }

          continue;
        }

        const filename = diagnostic.filename
          .replace(/^\.\//, "");

        if (!sources.has(filename)) {
          throw new Error("Unexpected diagnostic source");
        }

        diagnostics.push({
          ...diagnostic,
          filename,
        });
      }
    }

    return {
      diagnostics,
      oxlintVersion,
      policyDigest,
      readSource: (filename) =>
        sources.get(filename) ?? null,
    };
  } finally {
    rmSync(root, {
      recursive: true,
      force: true,
    });
  }
}
