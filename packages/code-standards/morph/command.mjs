import { readFile, writeFile, lstat } from "node:fs/promises";
import { parseArgs } from "node:util";
import { applyMorph } from "./engine.mjs";
import { measure } from "./metrics.mjs";

export async function runMorph(args) {
  const { values, positionals } = parseArgs({
    args,
    allowPositionals: true,
    options: {
      safe: { type: "boolean" },
      write: { type: "boolean" },
      "dry-run": { type: "boolean" },
      json: { type: "boolean" },
      help: { type: "boolean", short: "h" },
    },
  });
  const [mode, ...files] = positionals;
  if (values.help || !mode) {
    console.log("rod-standards morph scan|plan|fix FILE... [--safe] [--write] [--json]");
    return;
  }
  if (!["scan", "plan", "fix"].includes(mode) || !files.length) {
    throw new Error("Choose scan, plan or fix and explicit source files");
  }
  if (values.write && (mode !== "fix" || !values.safe || values["dry-run"])) {
    throw new Error("--write requires fix --safe and cannot be combined with --dry-run");
  }
  const reports = [];
  for (const file of [...new Set(files)]) {
    if (!/\.(?:[cm]?[jt]s|[jt]sx)$/.test(file) || !(await lstat(file)).isFile()) {
      throw new Error("Expected a regular JS/TS source file: " + file);
    }
    const source = await readFile(file, "utf8");
    const before = measure(file, source);
    const result = mode === "scan" ? { output: source, edits: [] } : applyMorph(file, source);
    reports.push({ file, before, after: measure(file, result.output), edits: result.edits, source, output: result.output });
  }
  if (values.write) {
    for (const report of reports) {
      if (report.edits.length && await readFile(report.file, "utf8") !== report.source) {
        throw new Error("File changed during planning: " + report.file);
      }
    }
    for (const report of reports) {
      if (report.edits.length) await writeFile(report.file, report.output);
    }
  }
  const summary = reports.map(({ source, output, ...report }) => report);
  if (values.json) console.log(JSON.stringify(summary, null, 2));
  else for (const report of summary) {
    console.log(report.file + ": " + report.edits.length + " edits");
    console.log(JSON.stringify({ before: report.before, after: report.after }, null, 2));
    for (const edit of report.edits) console.log(edit.rule + " [" + edit.start + ":" + edit.end + "] => " + edit.text);
  }
}
