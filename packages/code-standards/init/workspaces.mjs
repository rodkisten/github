import { readFile } from 'node:fs/promises';
import { resolve, relative } from 'node:path';
import { execFileSync } from 'node:child_process';
import { detectPreset } from './detect.mjs';
import { detectContext } from './context.mjs';

export async function discoverProjects(root) {
  const manifest = JSON.parse(
    await readFile(resolve(root, 'package.json'), 'utf8'),
  );

  let workspace = false;

  try {
    await readFile(resolve(root, 'pnpm-workspace.yaml'));
    workspace = true;
  } catch (error) {
    if (error.code !== 'ENOENT') throw error;
  }

  if (!workspace) {
    return [{
      path: '.',
      name: manifest.name,
      preset: detectPreset(manifest, await detectContext(root)),
    }];
  }

  const output = execFileSync(
    'pnpm',
    ['list', '-r', '--depth', '-1', '--json'],
    {
      cwd: root,
      encoding: 'utf8',
      maxBuffer: 16 * 1024 * 1024,
    },
  );

  const projects = [{
    path: '.',
    name: manifest.name,
    preset: 'base',
  }];

  for (const entry of JSON.parse(output)) {
    if (!entry.path) continue;

    const path = relative(root, entry.path);

    if (!path) continue;

    if (path.startsWith('../') || path === '..') {
      throw new Error(`Workspace outside repository: ${path}`);
    }

    const pkg = JSON.parse(
      await readFile(
        resolve(root, path, 'package.json'),
        'utf8',
      ),
    );

    projects.push({
      path,
      name: pkg.name,
      preset: detectPreset(pkg, await detectContext(root, path)),
    });
  }

  return projects.sort(
    (a, b) => a.path.localeCompare(b.path),
  );
}
