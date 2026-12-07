import { runLint } from "./lint.mjs"
import { runTool } from "./run.mjs";
import { spaceTrackedFiles } from "./spacing-files.mjs";

export function runFix(args = [], lint = runLint, format = runTool, spacing = spaceTrackedFiles) {
  if (args.some(arg => !["--type-aware", "--check"].includes(arg))) {
    throw new Error("Usage: fix [--type-aware] [--check]")
  }

  const check = args.includes("--check")

  lint([
    ...(check ? [] : ["--fix"]),
    ...(args.includes("--type-aware") ? ["--type-aware"] : []),
  ])

  const lintStatus = process.exitCode ?? 0

  if (lintStatus > 1) return

  format("oxfmt", check ? ["--check", "."] : ["."])

  const formatStatus = process.exitCode ?? 0;
  const spacingStatus = formatStatus === 0 ? spacing(check) : 0;
  process.exitCode = Math.max(lintStatus, formatStatus, spacingStatus);
}
