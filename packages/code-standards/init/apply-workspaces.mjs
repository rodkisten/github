import { lstat, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createWorkspacePlan } from './workspace-plan.mjs';

export async function applyWorkspaces(root, options = {}) {
  const projects = await createWorkspacePlan(root);
  const changes = [];
  const skipped = [];

  for (const project of projects) {
    if (project.path === '.') continue;

    const name = `${project.path}/.oxlintrc.json`;
    const path = resolve(root, name);

    try {
      await lstat(path);
      skipped.push(name);
      continue;
    } catch (error) {
      if (error.code !== 'ENOENT') throw error;
    }

    if (!options.dryRun) {
      await writeFile(
        path,
        JSON.stringify(project.config, null, 2) + '\n',
        { flag: 'wx' },
      );
    }

    changes.push(name);
  }

  return { projects, changes, skipped };
}
