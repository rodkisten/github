import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import {
  mkdtempSync,
  writeFileSync,
  rmSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import {
  filterGitIgnored,
} from '../architecture/git-ignore.mjs';

test('gitignore excludes ignored files but keeps tracked files', t => {
  const cwd = mkdtempSync(join(tmpdir(), 'rod-ignore-'));
  const previous = process.cwd();

  t.after(() => {
    process.chdir(previous);
    rmSync(cwd, { recursive: true, force: true });
  });

  execFileSync('git', ['init', '-q'], { cwd });

  writeFileSync(join(cwd, '.gitignore'), 'ignored*.ts\n');

  for (const name of [
    'visible.ts',
    'ignored.ts',
    'ignored-tracked.ts',
  ]) {
    writeFileSync(join(cwd, name), 'export const value = 1;');
  }

  execFileSync(
    'git',
    ['add', '-f', 'ignored-tracked.ts'],
    { cwd },
  );

  process.chdir(cwd);

  const result = filterGitIgnored([
    join(cwd, 'visible.ts'),
    join(cwd, 'ignored.ts'),
    join(cwd, 'ignored-tracked.ts'),
  ]);

  return result.then(files => {
    assert.deepEqual(files, [
      join(cwd, 'visible.ts'),
      join(cwd, 'ignored-tracked.ts'),
    ]);
  });
});
