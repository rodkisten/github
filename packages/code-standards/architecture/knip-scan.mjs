import { execFile } from 'node:child_process';
import { promisify } from 'node:util';

import { resolveBinary } from '../tools/resolve-binary.mjs';
import { normalizeKnip } from './knip-report.mjs';

const execute = promisify(execFile);

export async function scanUnused(root = process.cwd()) {
  const binary = resolveBinary('knip');

  let stdout;

  try {
    ({ stdout } = await execute(
      process.execPath,
      [
        binary,
        '--reporter', 'json',
        '--no-progress',
        '--exclude', 'cycles',
      ],
      {
        cwd: root,
        timeout: 600_000,
        maxBuffer: 64 * 1024 * 1024,
      },
    ));
  } catch (error) {
    if (error.code !== 1 || error.killed || error.signal) {
      throw error;
    }

    stdout = error.stdout;
  }

  return normalizeKnip(JSON.parse(stdout));
}
