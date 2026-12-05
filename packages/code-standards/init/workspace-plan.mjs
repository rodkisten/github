import { resolve, relative } from 'node:path';
import { discoverProjects } from './workspaces.mjs';

export async function createWorkspacePlan(root) {
  const projects = await discoverProjects(root);

  return projects.map(project => {
    const preset = resolve(
      root,
      'node_modules/@rodkisten/code-standards/oxlint',
      `${project.preset}.json`,
    );

    let configPath = relative(
      resolve(root, project.path),
      preset,
    ).replaceAll('\\', '/');

    if (!configPath.startsWith('.')) {
      configPath = `./${configPath}`;
    }

    return {
      ...project,
      config: {
        extends: [configPath],
      },
    };
  });
}
