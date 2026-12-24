#!/usr/bin/env node

import { parseArgs } from "node:util";
import { readFile } from "node:fs/promises";
import {
  normalizeDependencies,
  normalizeDuplicates,
} from "../architecture/quality-reports.mjs";
import { audit } from "../architecture/audit.mjs";
import { createScope } from "../architecture/baseline-scope.mjs";
import { scanQuality } from "../architecture/full-scan.mjs";
import {
  compareBaseline,
  loadBaseline,
  saveBaseline,
  tightenBaseline,
} from "../architecture/baseline.mjs";
import { formatReport } from "../architecture/reporter.mjs";

async function main() {
  const command = process.argv[2];

  if (command === "graph" || command === "cycles") {
    const { runGraph } = await import("../architecture/graph-command.mjs");
    return runGraph(command, process.argv.slice(3));
  }

  const qualityMode = ["architecture", "duplicates"].includes(command)
    ? command
    : "both";
  if (qualityMode !== "both") {
    process.argv.splice(2, 1, "--full");
  }

  if (command === "unused") {
    process.argv.splice(2, 1, ".", "--unused", "--unused-only");
  }

  if (command === "lint") {
    const { runLint } = await import("../tools/lint.mjs");
    return runLint(process.argv.slice(3));
  }

  if (command === "fix") {
    const { runFix } = await import("../tools/fix.mjs");
    return runFix(process.argv.slice(3));
  }

  if (command === "format") {
    const { runTool } = await import("../tools/run.mjs");

    return runTool("oxfmt", process.argv.slice(3));
  }

  if (command === "workspaces") {
    const { createWorkspacePlan } = await import("../init/workspace-plan.mjs");

    const plan = await createWorkspacePlan(process.cwd());

    console.log(JSON.stringify(plan, null, 2));
    return;
  }

  if (process.argv[2] === "init") {
    const { runInit } = await import("../init/command.mjs");
    return runInit(process.argv.slice(3));
  }

  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      json: { type: "boolean" },
      full: { type: "boolean" },
      unused: { type: "boolean" },
      "unused-only": { type: "boolean" },
      scanner: { type: "string" },
      "dependency-report": { type: "string" },
      "duplicates-report": { type: "string" },
      baseline: { type: "string" },
      "update-baseline": { type: "string" },
      "write-baseline": { type: "string" },
      "report-only": { type: "boolean" },
      help: { type: "boolean", short: "h" },
    },
  });

  if (values.help) {
    console.log(`
Rod Code Standards

Usage:
  rod-standards [paths...] [options]
  rod-standards init [--dry-run] [--preset PRESET]

Options:
  --json                 Machine-readable JSON report
  --full                 Run architecture and duplication scanners
  --unused               Include Knip analysis
  unused                 Run only Knip analysis
  architecture           Run AST and dependency architecture checks
  duplicates             Run only duplication checks
  cycles                 Report circular dependencies
  graph                  Export dependency graph (JSON or Mermaid)
  --scanner FILE         Override the quality scanner path
  --dependency-report FILE Import dependency-cruiser JSON
  --duplicates-report FILE Import jscpd JSON
  --report-only   Do not fail on policy violations
  --update-baseline FILE Reduce existing debt after a full audit
  --baseline FILE        Compare against existing debt
  --write-baseline FILE  Record current debt in a new file
  -h, --help             Show help

Exit codes:
  0  Passed or report-only
  1  Architecture violations
  2  Execution or parsing errors
`);
    return;
  }

  if (values.scanner && !values.full) {
    throw new Error("--scanner requires --full");
  }

  if (
    values.full &&
    (values["dependency-report"] || values["duplicates-report"])
  ) {
    throw new Error("--full cannot be combined with imported reports");
  }

  if (
    (values.scanner ||
      values["dependency-report"] ||
      values["duplicates-report"]) &&
    (values.baseline || values["write-baseline"] || values["update-baseline"])
  ) {
    throw new Error(
      "Baselines require the standard scanners, not imported reports or scanner overrides",
    );
  }

  if (values.unused && positionals.some((path) => path !== ".")) {
    throw new Error("Knip requires a full repository audit");
  }

  if (
    values["unused-only"] &&
    (!values.unused ||
      values.full ||
      values["dependency-report"] ||
      values["duplicates-report"])
  ) {
    throw new Error("Invalid unused-only scanner combination");
  }

  const started = performance.now();
  const report =
    values["unused-only"] || qualityMode === "duplicates"
      ? {
          schemaVersion: 1,
          ok: true,
          summary: { scannedFiles: 0 },
          violations: [],
          errors: [],
        }
      : await audit(positionals.length ? positionals : ["."]);

  report.scope = createScope(positionals.length ? positionals : ["."], [
    ...(values["unused-only"] || qualityMode === "duplicates" ? [] : ["ast"]),
    ...(values.full
      ? [
          ...(qualityMode !== "duplicates"
            ? ["dependency-cruiser", "workflow-policy"]
            : []),
          ...(qualityMode !== "architecture" ? ["jscpd"] : []),
        ]
      : []),
    ...(values.unused ? ["knip"] : []),
  ]);

  if (values.full) {
    const quality = await scanQuality(
      positionals.length ? positionals : ["."],
      { scanner: values.scanner, mode: qualityMode },
    );

    report.violations.push(...quality.violations);
    report.errors.push(...quality.errors);
    report.quality = quality.summary;
  }

  for (const [option, normalize] of [
    ["dependency-report", normalizeDependencies],
    ["duplicates-report", normalizeDuplicates],
  ]) {
    if (!values[option]) continue;

    const raw = JSON.parse(await readFile(values[option], "utf8"));

    report.violations.push(...normalize(raw));
  }

  if (values.unused) {
    try {
      const { scanUnused } = await import("../architecture/knip-scan.mjs");

      report.violations.push(...(await scanUnused()));
    } catch (error) {
      report.errors.push({
        file: "quality/knip",
        message: error.message,
      });
    }
  }

  report.summary.errors = report.errors.length;
  report.summary.durationMs = Math.round(performance.now() - started);

  report.summary.violations = report.violations.length;
  report.summary.affectedFiles = new Set(
    report.violations.map((item) => item.file),
  ).size;

  report.ok =
    !report.violations.some(
      (item) => item.severity !== "warning" && item.severity !== "warn",
    ) && report.errors.length === 0;

  const baselineModes = [
    values.baseline,
    values["write-baseline"],
    values["update-baseline"],
  ].filter(Boolean);

  if (baselineModes.length > 1) {
    throw new Error("Choose baseline comparison or creation");
  }

  if (values["update-baseline"]) {
    if (
      positionals.length &&
      (positionals.length !== 1 || positionals[0] !== ".")
    ) {
      throw new Error("Baseline updates require a full repository audit");
    }

    await tightenBaseline(values["update-baseline"], report);
    values.baseline = values["update-baseline"];
  }

  if (values["write-baseline"]) {
    await saveBaseline(values["write-baseline"], report);
  }

  if (values.baseline) {
    const baseline = await loadBaseline(values.baseline);
    const comparison = compareBaseline(report, baseline);

    report.baseline = {
      known: comparison.known.length,
      introduced: comparison.introduced.length,
      worsened: comparison.worsened.length,
      resolved: comparison.resolved.length,
    };

    report.knownViolations = comparison.known;
    report.worsenedViolations = comparison.worsened;
    report.violations = comparison.introduced;

    report.summary.violations = report.violations.length;
    report.summary.affectedFiles = new Set(
      report.violations.map((item) => item.file),
    ).size;

    report.ok =
      !report.violations.some(
        (item) => item.severity !== "warning" && item.severity !== "warn",
      ) && report.errors.length === 0;
  }

  console.log(
    values.json ? JSON.stringify(report, null, 2) : formatReport(report),
  );

  process.exitCode = report.errors.length
    ? 2
    : report.violations.some(
          (item) => item.severity !== "warning" && item.severity !== "warn",
        ) &&
        !values["report-only"] &&
        !values["write-baseline"]
      ? 1
      : 0;
}

main().catch((error) => {
  console.error(error.message);
  process.exitCode = 2;
});
