import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, writeFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { scanQuality } from '../architecture/full-scan.mjs';

for (const mode of ['architecture', 'duplicates']) {
  test('quality scanner isolates ' + mode, async t => {
    const dir = await mkdtemp(join(tmpdir(), 'rod-mode-'));
    t.after(() => rm(dir, { recursive: true, force: true }));
    const scanner = join(dir, 'scanner.mjs');
    await writeFile(scanner, `
      import { writeFileSync } from 'node:fs';
      if (process.argv[2] !== ${JSON.stringify(mode)}) process.exit(2);
      writeFileSync(process.env.QUALITY_OUTPUT, JSON.stringify({
        schemaVersion: 1, errors: [],
        architecture: process.argv[2] === 'architecture'
          ? { summary: { violations: [] } } : null,
        duplicates: process.argv[2] === 'duplicates'
          ? { duplicates: [] } : null,
      }));
    `);
    const result = await scanQuality(['.'], { scanner, mode });
    assert.deepEqual(result.errors, []);
    assert.deepEqual(result.violations, []);
  });
}
