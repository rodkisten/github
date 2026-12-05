import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { dirname, resolve, join } from 'node:path';

const require = createRequire(import.meta.url);

export function resolveBinary(packageName, binaryName = packageName) {
  const locations = require.resolve.paths(packageName) ?? [];

  for (const location of locations) {
    const manifestPath = join(
      location,
      packageName,
      'package.json',
    );

    let manifest;

    try {
      manifest = JSON.parse(
        readFileSync(manifestPath, 'utf8'),
      );
    } catch (error) {
      if (error.code === 'ENOENT') continue;
      throw error;
    }

    if (manifest.name !== packageName) {
      throw new Error(`Unexpected package: ${manifest.name}`);
    }

    const entry =
      typeof manifest.bin === 'string'
        ? manifest.bin
        : manifest.bin?.[binaryName];

    if (typeof entry !== 'string' || !entry) {
      throw new Error(`Missing binary: ${binaryName}`);
    }

    return resolve(dirname(manifestPath), entry);
  }

  throw new Error(`Package not installed: ${packageName}`);
}
