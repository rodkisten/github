import { readFile } from "node:fs/promises";
import { relative } from "node:path";
import { performance } from "node:perf_hooks";

import { discoverSources } from "./discover.mjs";
import { createSourceContext } from "./source-context.mjs";
import { inspectFunctionBudgets } from "./function-budget.mjs";
import { inspectComponentExports } from "./component-exports.mjs";

export async function audit(paths) {
  const start = performance.now();
  const files = await discoverSources(paths);
  const violations = [];
  const errors = [];

  for (const file of files) {
    const path = relative(process.cwd(), file);

    try {
      const source = await readFile(file, "utf8");
      const context = createSourceContext(file, source);

      for (const violation of inspectFunctionBudgets(file, source, context)) {
        violations.push({
          rule: "architecture/function-budget",
          severity: "warning",
          file: path,
          ...violation,
        });
      }
      for (const violation of inspectComponentExports(file, source, context)) {
        violations.push({ file: path, ...violation });
      }
    } catch (error) {
      errors.push({
        file: path,
        message: error.message,
      });
    }
  }

  return {
    schemaVersion: 1,
    ok:
      violations.every((item) => item.severity === "warning") &&
      errors.length === 0,
    summary: {
      scannedFiles: files.length,
      affectedFiles: new Set(violations.map((item) => item.file)).size,
      violations: violations.length,
      errors: errors.length,
      durationMs: Math.round(performance.now() - start),
    },
    violations,
    errors,
  };
}
