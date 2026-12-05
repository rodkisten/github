import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import { resolve, relative, isAbsolute } from 'node:path';

const execute = promisify(execFile);

export async function filterGitIgnored(files) {
  let root;

  try {
    const result = await execute(
      'git',
      ['rev-parse', '--show-toplevel'],
      { cwd: process.cwd() },
    );

    root = result.stdout.trim();
  } catch (error) {
    if (
      error.code === 'ENOENT' ||
      error.stderr?.includes('not a git repository')
    ) {
      return files;
    }

    throw error;
  }

  const { stdout } = await execute(
    'git',
    [
      'ls-files',
      '--cached',
      '--others',
      '--exclude-standard',
      '-z',
    ],
    {
      cwd: root,
      maxBuffer: 64 * 1024 * 1024,
    },
  );

  const allowed = new Set(
    stdout
      .split('\0')
      .filter(Boolean)
      .map(file => resolve(root, file)),
  );

  return files.filter(file => {
    const path = relative(root, file);

    const outside =
      path === '..' ||
      path.startsWith('../') ||
      isAbsolute(path);

    return outside || allowed.has(file);
  });
}
