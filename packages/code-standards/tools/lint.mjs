import { runComplexityCommand } from "./complexity-command.mjs";
import { createRequire } from "node:module";
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { resolveBinary } from "./resolve-binary.mjs";
import {
  BASELINE_FILE,
  fingerprint,
  countFingerprints,
  compareFingerprints,
  readBaseline,
  saveBaseline,
} from "./lint-baseline.mjs";

import { guardBaseline } from "./lint-baseline-guard.mjs";

export function runLint(args = []) {
  if (args.includes("--ratchet-ref")) {
    return runComplexityCommand(args);
  }

  if (args.includes("--guard-baseline")) {
    if (args.length !== 2 || args[0] !== "--guard-baseline") {
      throw new Error("Usage: lint --guard-baseline <git-ref>");
    }

    return guardBaseline(args[1]);
  }

  if (args.length === 1 && ["--version", "-V"].includes(args[0])) {
    const result = spawnSync(resolveBinary("oxlint"), ["--version"], {
      stdio: "inherit",
    });

    if (result.error) throw result.error;

    process.exitCode = result.status ?? 2;
    return;
  }

  const options = new Set(args);

  if (options.has("--help") || options.has("-h")) {
    console.log(`
Rod Standards · Oxlint

  lint                    Check against baseline
  lint --guard-baseline <git-ref>  Reject baseline growth
  lint --ratchet-ref <git-ref> [--json]  Supplemental complexity gate
  lint --full             Ignore baseline
  lint --write-baseline   Create initial baseline
  lint --update-baseline  Remove resolved debt
  lint --json             Structured report
  lint --type-aware       Enable type-aware rules
  lint --fix              Apply safe fixes
  lint --fix-suggestions  Apply suggestions
  lint --fix-dangerously  Apply dangerous fixes

Exit codes:
  0  Passed
  1  New lint violations
  2  Execution or baseline error
`);
    return;
  }

  const nativeFlags = [
    "--type-aware",
    "--fix",
    "--fix-suggestions",
    "--fix-dangerously",
  ];

  const supported = new Set([
    ...nativeFlags,
    "--full",
    "--json",
    "--write-baseline",
    "--update-baseline",
  ]);

  for (const arg of args) {
    if (!supported.has(arg)) {
      throw new Error(`Unsupported lint option: ${arg}`);
    }
  }

  const create = options.has("--write-baseline");
  const update = options.has("--update-baseline");
  const full = options.has("--full");
  const json = options.has("--json");

  if ([create, update, full].filter(Boolean).length > 1) {
    throw new Error("Conflicting baseline modes");
  }

  const fixFlags = nativeFlags.filter(
    (flag) => flag.startsWith("--fix") && options.has(flag),
  );

  if (fixFlags.length > 1) {
    throw new Error("Conflicting autofix modes");
  }

  if (fixFlags.length && (create || update)) {
    throw new Error("Autofix cannot modify the baseline");
  }

  const path = resolve(BASELINE_FILE);

  if (create && existsSync(path)) {
    throw new Error("Baseline already exists");
  }

  if (update && !existsSync(path)) {
    throw new Error("Baseline does not exist");
  }

  const env = { ...process.env };

  if (options.has("--type-aware")) {
    const require = createRequire(resolveBinary("oxlint-tsgolint", "tsgolint"));

    const platform = `${process.platform}-${process.arch}`;
    const executable =
      process.platform === "win32" ? "tsgolint.exe" : "tsgolint";

    env.OXLINT_TSGOLINT_PATH = require.resolve(
      `@oxlint-tsgolint/${platform}/${executable}`,
    );
  }

  const started = performance.now();

  const result = spawnSync(
    resolveBinary("oxlint"),
    [
      "--format",
      "json",
      ...nativeFlags.filter((flag) => options.has(flag)),
      ".",
    ],
    {
      encoding: "utf8",
      maxBuffer: 64 * 1024 * 1024,
      env,
    },
  );

  if (result.error) throw result.error;

  if (result.signal || ![0, 1].includes(result.status)) {
    throw new Error(
      `Oxlint execution failed: ${result.stderr || result.status}`,
    );
  }

  let raw;

  try {
    raw = JSON.parse(result.stdout);
  } catch {
    throw new Error(
      `Invalid Oxlint JSON: ${result.stderr || result.stdout.slice(0, 500)}`,
    );
  }

  if (!Array.isArray(raw.diagnostics)) {
    throw new Error("Missing Oxlint diagnostics");
  }

  const diagnostics = raw.diagnostics;

  for (const diagnostic of diagnostics) {
    if (
      typeof diagnostic.filename !== "string" ||
      typeof diagnostic.code !== "string" ||
      !["error", "warning"].includes(diagnostic.severity)
    ) {
      throw new Error(`Unsupported Oxlint diagnostic: ${diagnostic.message}`);
    }
  }

  const errors = diagnostics.filter(
    (diagnostic) => diagnostic.severity === "error",
  );

  const warnings = diagnostics.filter(
    (diagnostic) => diagnostic.severity === "warning",
  );

  if (result.status === 1 && errors.length === 0) {
    throw new Error("Oxlint failed without error diagnostics");
  }

  const keys = errors.map((diagnostic) => fingerprint(diagnostic));

  const current = countFingerprints(keys);

  const baseline = !full && existsSync(path) ? readBaseline(path) : {};

  const comparison = compareFingerprints(keys, baseline);

  if (create) {
    saveBaseline(path, current, true);
  }

  if (update) {
    const reduced = {};

    for (const [key, count] of Object.entries(baseline)) {
      const remaining = Math.min(count, current[key] ?? 0);

      if (remaining > 0) {
        reduced[key] = remaining;
      }
    }

    saveBaseline(path, reduced);
  }

  const introduced = create
    ? []
    : comparison.introduced.map((index) => errors[index]);

  const report = {
    schemaVersion: 1,
    tool: "oxlint",
    ok: introduced.length === 0,
    summary: {
      total: diagnostics.length,
      errors: errors.length,
      warnings: warnings.length,
      known: create ? errors.length : comparison.known.length,
      introduced: introduced.length,
      resolved: comparison.resolved,
      durationMs: Math.round(performance.now() - started),
    },
    diagnostics: introduced,
    warnings,
  };

  if (json) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    for (const diagnostic of introduced.slice(0, 20)) {
      console.log(
        `${diagnostic.filename}: ${diagnostic.code}: ${diagnostic.message}`,
      );
    }

    if (introduced.length > 20) {
      console.log(`... ${introduced.length - 20} additional violations`);
    }

    console.log(
      `Oxlint · ${report.summary.known} known · ` +
        `${report.summary.introduced} new · ` +
        `${report.summary.resolved} resolved · ` +
        `${report.summary.warnings} warnings · ` +
        `${report.summary.durationMs}ms`,
    );
  }

  process.exitCode = report.ok ? 0 : 1;
}
