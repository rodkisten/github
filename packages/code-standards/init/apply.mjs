import { readFile, writeFile, lstat } from 'node:fs/promises';
import { resolve } from 'node:path';
import { createPlan } from './plan.mjs';

async function exists(path) {
  try {
    await lstat(path);
    return true;
  } catch (error) {
    if (error.code === 'ENOENT') return false;
    throw error;
  }
}

export async function initialize(root, options = {}) {
  const path = resolve(root, 'package.json');
  const manifest = JSON.parse(await readFile(path, 'utf8'));
  const plan = createPlan(manifest, options);
  const changes = [];
  const skipped = [];

  const scripts = { ...manifest.scripts };

  for (const [name, command] of Object.entries(plan.scripts)) {
    if (Object.hasOwn(scripts, name)) {
      skipped.push(`script:${name}`);
      continue;
    }

    scripts[name] = command;
    changes.push(`script:${name}`);
  }

  const files = [];

  for (const [name, content] of Object.entries(plan.files)) {
    if (await exists(resolve(root, name))) {
      skipped.push(name);
      continue;
    }

    files.push([name, JSON.stringify(content, null, 2) + '\n']);
    changes.push(name);
  }

  const formatter = '.oxfmtrc.json';

  if (await exists(resolve(root, formatter))) {
    skipped.push(formatter);
  } else {
    const content = await readFile(
      new URL('../oxfmt.json', import.meta.url),
      'utf8',
    );

    files.push([formatter, content]);
    changes.push(formatter);
  }

  if (!options.dryRun) {
    for (const [name, content] of files) {
      await writeFile(resolve(root, name), content, { flag: 'wx' });
    }

    if (changes.some(name => name.startsWith('script:'))) {
      await writeFile(
        path,
        JSON.stringify({ ...manifest, scripts }, null, 2) + '\n',
      );
    }
  }

  return {
    preset: plan.preset,
    dryRun: Boolean(options.dryRun),
    changes,
    skipped,
  };
}
