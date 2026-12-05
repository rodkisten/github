import { filterGitIgnored } from './git-ignore.mjs';
import { readdir, lstat } from 'node:fs/promises';
import { resolve, basename } from 'node:path';

const ignored = new Set([
  'node_modules',
  '.git',
  'dist',
  'build',
  'coverage',
  '.next',
  '.turbo',
  '.output',
  '.wrangler',
  'fixtures',
]);

const supported = /\.(?:[cm]?[jt]s|[jt]sx)$/;

export async function discoverSources(paths) {
  const files = new Set();

  async function visit(path) {
    const name = basename(path);

    if (ignored.has(name)) return;

    const stat = await lstat(path);

    if (stat.isSymbolicLink()) return;

    if (stat.isDirectory()) {
      const entries = await readdir(path);

      for (const entry of entries) {
        await visit(resolve(path, entry));
      }

      return;
    }

    if (
      stat.isFile() &&
      supported.test(name) &&
      !name.includes('.generated.') &&
      !/\.d\.[cm]?ts$/.test(name)
    ) {
      files.add(path);
    }
  }

  for (const path of paths) {
    await visit(resolve(path));
  }

  return filterGitIgnored([...files].sort());
}
