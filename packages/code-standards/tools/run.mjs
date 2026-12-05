import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { spawnSync } from 'node:child_process';

const require = createRequire(import.meta.url);

export function runTool(name, args) {
  if (!['oxlint', 'oxfmt'].includes(name)) {
    throw new Error(`Unsupported tool: ${name}`);
  }

  const manifestPath = require.resolve(
    `${name}/package.json`,
  );

  const manifest = JSON.parse(
    readFileSync(manifestPath, 'utf8'),
  );

  const entry = typeof manifest.bin === 'string'
    ? manifest.bin
    : manifest.bin?.[name];

  if (!entry) {
    throw new Error(`Missing binary: ${name}`);
  }

  const binary = resolve(
    dirname(manifestPath),
    entry,
  );

  const result = spawnSync(
    binary,
    args,
    { stdio: 'inherit' },
  );

  if (result.error) throw result.error;

  process.exitCode = result.status ?? 2;
}
