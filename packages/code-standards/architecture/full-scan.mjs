import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import {
  mkdtemp,
  readFile,
  rm,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

import {
  normalizeDependencies,
  normalizeDuplicates,
} from './quality-reports.mjs';

const execute = promisify(execFile);

const defaultScanner = fileURLToPath(
  new URL('../quality/scan.mjs', import.meta.url),
);

export async function scanQuality(
  paths,
  { scanner = defaultScanner, mode = 'both', includeGraph = false } = {},
) {
  if (!['both', 'architecture', 'duplicates'].includes(mode)) {
    throw new Error('Invalid quality scan mode');
  }
  if (
    !paths.length ||
    paths.some(path =>
      path.includes(',') ||
      path.startsWith('-') ||
      /[\r\n]/.test(path)
    )
  ) {
    throw new Error('Invalid quality scan paths');
  }

  const directory = await mkdtemp(
    join(tmpdir(), 'rod-quality-'),
  );

  const output = join(directory, 'quality.json');

  const env = {
    ...process.env,
    QUALITY_PATHS: paths.join(','),
    QUALITY_OUTPUT: output,
    QUALITY_FAIL_ON_FINDINGS: 'false',
    RUNNER_TEMP: directory,
  };

  delete env.QUALITY_BASELINE;
  delete env.GITHUB_OUTPUT;
  delete env.GITHUB_STEP_SUMMARY;

  try {
    let executionError;

    try {
      await execute(
        process.execPath,
        [resolve(scanner), mode],
        {
          env,
          maxBuffer: 64 * 1024 * 1024,
          timeout: 10 * 60 * 1000,
        },
      );
    } catch (error) {
      executionError = error;
    }

    let raw;

    try {
      raw = JSON.parse(await readFile(output, 'utf8'));
    } catch (error) {
      throw new Error(
        `Quality scanner did not produce a valid report: ${
          executionError?.message ?? error.message
        }`,
      );
    }

    if (
      raw.schemaVersion !== 1 ||
      !Array.isArray(raw.errors)
    ) {
      throw new Error('Invalid quality scanner report');
    }

    const errors = raw.errors.map(error => ({
      file: `quality/${error.tool}`,
      message: error.message,
    }));

    if (executionError && !errors.length) {
      errors.push({
        file: 'quality/scanner',
        message: executionError.message,
      });
    }

    const violations = [];

    for (const [name, normalize] of [
      ['architecture', normalizeDependencies],
      ['duplicates', normalizeDuplicates],
    ]) {
      if (mode !== 'both' && mode !== name) continue;
      if (raw.errors.some(error => error.tool === name)) {
        continue;
      }

      try {
        violations.push(...normalize(raw[name]));
      } catch (error) {
        errors.push({
          file: `quality/${name}`,
          message: error.message,
        });
      }
    }

    return {
      violations,
      errors,
      ...(includeGraph ? { modules: raw.architecture?.modules } : {}),
      summary: {
        dependencyViolations:
          raw.architecture?.summary?.violations?.length ?? 0,
        duplicateBlocks:
          raw.duplicates?.duplicates?.length ?? 0,
      },
    };
  } finally {
    await rm(directory, {
      recursive: true,
      force: true,
    });
  }
}
