import { compareGitComplexity } from "./complexity-runtime.mjs";

export function parseComplexityArgs(args) {
  if (
    !Array.isArray(args) ||
    args[0] !== "--ratchet-ref" ||
    !args[1] ||
    args[1].startsWith("-") ||
    args.length > 3 ||
    (args.length === 3 && args[2] !== "--json")
  ) {
    throw new Error("Usage: lint --ratchet-ref <git-ref> [--json]");
  }

  return {
    ref: args[1],
    json: args[2] === "--json",
  };
}

export function runComplexityCommand(args) {
  const options = parseComplexityArgs(args);

  const report = compareGitComplexity(process.cwd(), options.ref);

  if (options.json) {
    console.log(
      JSON.stringify({
        ...report,
        tool: "complexity-ratchet",
        mode: "supplemental",
      }),
    );
  } else {
    console.log(`Ratchet: ${report.ok ? "PASS" : "FAIL"}`);

    console.log(
      `Files: ${report.files.after}; ` +
        `regressions: ${report.summary.regressions}; ` +
        `improved: ${report.summary.improved}; ` +
        `unresolved: ${report.unresolved.after.length}`,
    );

    console.log(
      `Debt: ${report.summary.debtBefore} -> ` + `${report.summary.debtAfter}`,
    );

    for (const entry of report.regressions.slice(0, 10)) {
      console.log(
        `${entry.identity}: ` +
          `${entry.previous ?? "new"} -> ` +
          `${entry.current}`,
      );
    }

    for (const diagnostic of report.unresolved.after.slice(0, 5)) {
      console.log(`${diagnostic.filename}: ${diagnostic.message}`);
    }

    console.log(`Base: ${report.base.slice(0, 12)}`);

    console.log("Supplemental gate; native lint remains required.");
  }

  process.exitCode = report.ok ? 0 : 1;
}
