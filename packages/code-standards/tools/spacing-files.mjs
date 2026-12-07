import { execFileSync } from "node:child_process";
import { lstatSync, readFileSync, writeFileSync, existsSync } from "node:fs";
import { spaceStatements } from "./statement-spacing.mjs";

export function spaceTrackedFiles(check = false) {
  const paths = execFileSync("git", ["ls-files", "-z", "--", "."], {
    encoding: "utf8",
    maxBuffer: 32 * 1024 * 1024,
  }).split("\0").filter(Boolean);
  const changes = [];
  for (const path of paths) {
    if (!/\.[cm]?[jt]sx?$/.test(path)) continue;
    if (/(^|\/)(dist|coverage|node_modules|fixtures|vendor)(\/|$)|\.generated\.|\.d\.[cm]?ts$/.test(path)) continue;
    if (!existsSync(path) || !lstatSync(path).isFile()) continue;
    const source = readFileSync(path, "utf8");
    const output = spaceStatements(path, source);
    if (source !== output) changes.push({ path, output });
  }
  if (!check) {
    for (const { path, output } of changes) writeFileSync(path, output, "utf8");
  }
  console.log(`Statement spacing: ${changes.length} file(s) ${check ? "need formatting" : "formatted"}`);
  return check && changes.length ? 1 : 0;
}
