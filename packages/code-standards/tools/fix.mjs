import { runLint } from "./lint.mjs"
import { runTool } from "./run.mjs"

export function runFix(args = [], lint = runLint, format = runTool) {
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

  process.exitCode = Math.max(lintStatus, process.exitCode ?? 0)
}
