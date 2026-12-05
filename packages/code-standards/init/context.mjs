import { access } from 'node:fs/promises';
import { resolve } from 'node:path';

async function hasFile(root, name) {
  try {
    await access(resolve(root, name));
    return true;
  } catch (error) {
    if (error.code === 'ENOENT') return false;
    throw error;
  }
}

export async function detectContext(root, path = '.') {
  const directory = resolve(root, path);

  const workerConfigs = await Promise.all(
    ['wrangler.toml', 'wrangler.json', 'wrangler.jsonc']
      .map(name => hasFile(directory, name)),
  );

  return {
    path,
    workerConfig: workerConfigs.some(Boolean),
    userscript: /(^|\/)userscripts?(\/|$)/.test(path),
  };
}
