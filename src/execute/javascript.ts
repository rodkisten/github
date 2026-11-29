import { runAction } from '../utils/action.js';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { createRequire } from 'node:module';

runAction('Execute JavaScript', async ({ core, step, cmd, logger, octoKit: gh }) => {
  const token = process.env.ROD_EXEC_TOKEN;
  delete process.env.ROD_EXEC_TOKEN;
  if (token) core.setSecret(token);
  const github = token ? gh.getOctokit(token) : undefined;
  const context = gh.context;
  const exec = async (command: string): Promise<void> => {
    await step('Execute shell command', async () => {
      await cmd(command).shell('/bin/bash').inherit().pipefail();
    });
  };
  const require = createRequire(resolve(process.cwd(), 'package.json'));
  const helpers = { core, github, context, exec, logger, require };
  let result: unknown;
  if (process.env.FILE) {
    const mod = await import(pathToFileURL(resolve(process.cwd(), process.env.FILE)).href);
    if (typeof mod.default !== 'function') throw new Error('JavaScript file must export a default function');
    result = await step('Execute JavaScript module', () => mod.default(helpers));
  } else {
    const AsyncFunction = Object.getPrototypeOf(async function () {}).constructor;
    result = await step('Execute inline JavaScript', () =>
      new AsyncFunction(...Object.keys(helpers), process.env.SCRIPT ?? '')(...Object.values(helpers))
    );
  }
  await step('Publish execution result', () => core.setOutput('result', JSON.stringify(result ?? null)));
});
