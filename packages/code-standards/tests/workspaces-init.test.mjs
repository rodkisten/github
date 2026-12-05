import test from 'node:test';
import assert from 'node:assert/strict';
import {
  mkdtemp,
  writeFile,
  rm,
} from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { discoverProjects } from '../init/workspaces.mjs';
import { createWorkspacePlan } from '../init/workspace-plan.mjs';

const cli = fileURLToPath(
  new URL('../bin/rod-standards.mjs', import.meta.url),
);

async function fixture(t) {
  const root = await mkdtemp(
    join(tmpdir(), 'rod-workspaces-'),
  );

  t.after(() => rm(root, {
    recursive: true,
    force: true,
  }));

  await writeFile(
    join(root, 'package.json'),
    JSON.stringify({
      name: 'fixture',
      dependencies: { react: '19' },
    }),
  );

  return root;
}

test('standalone project is detected', async t => {
  const root = await fixture(t);
  const projects = await discoverProjects(root);

  assert.equal(projects.length, 1);
  assert.equal(projects[0].preset, 'react');
});

test('workspace plan references central preset', async t => {
  const root = await fixture(t);
  const plan = await createWorkspacePlan(root);

  assert.deepEqual(plan[0].config.extends, [
    './node_modules/@rodkisten/code-standards/oxlint/react.json',
  ]);
});

for (const command of ['lint', 'format']) {
  test(`${command} exposes bundled tool`, () => {
    const result = spawnSync(
      process.execPath,
      [cli, command, '--version'],
      { encoding: 'utf8' },
    );

    assert.equal(result.status, 0, result.stderr);
    assert.match(result.stdout, /\d+\.\d+\.\d+/);
  });
}
