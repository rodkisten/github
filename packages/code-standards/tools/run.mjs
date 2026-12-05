import { resolveBinary } from './resolve-binary.mjs';
import { spawnSync } from 'node:child_process';


export function runTool(name, args) {
  if (!['oxlint', 'oxfmt'].includes(name)) {
    throw new Error(`Unsupported tool: ${name}`);
  }

  const binary = resolveBinary(name);
  const result = spawnSync(
    binary,
    args,
    { stdio: 'inherit' },
  );

  if (result.error) throw result.error;

  process.exitCode = result.status ?? 2;
}
