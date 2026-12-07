import { readFileSync, writeFileSync } from "node:fs";
import { spaceStatements } from "./statement-spacing.mjs";

const check = process.argv.includes("--check");
const files = process.argv.slice(2).filter((arg) => arg !== "--check");
let changed = 0;
for (const path of files) {
  if (!/\.[cm]?[jt]sx?$/.test(path)) continue;
  if (/(^|\/)(dist|coverage|node_modules|fixtures|vendor)(\/|$)|\.generated\.|\.d\.[cm]?ts$/.test(path)) continue;
  const source = readFileSync(path, "utf8");
  const output = spaceStatements(path, source);
  if (source === output) continue;
  changed++;
  if (!check) writeFileSync(path, output, "utf8");
}
console.log(`Statement spacing: ${changed} changed file(s)`);
if (check && changed) process.exitCode = 1;
