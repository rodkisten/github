import * as core from '@actions/core';
import { formatDuration, logger, style } from './logger.js';
import * as utils from './inputs.js';
import { summary } from './summary.js';
import { cmd } from './cmd.js';
import * as git from './git.js';
import * as octoKit from '@actions/github';

export interface ActionContext {
  step: typeof logger.step;
  core: typeof core;
  logger: typeof logger;
  utils: typeof utils;
  cmd: typeof cmd;
  style: typeof style;
  summary: typeof summary;
  git: typeof git;
  octoKit: typeof octoKit;
}

/**
 * Wrapper padronizado para entrypoints de GitHub Actions.
 * Garante tratamento consistente de erros e logs padronizados sem boilerplate duplicado.
 */
export async function runAction(
  name: string,
  fn: (ctx: ActionContext) => Promise<void>
): Promise<void> {
  const started = performance.now();
  logger.info(`Starting ${name}`);
  try {
    await logger.step(
      name,
      () => fn({ core, logger, utils, cmd, style, summary, git, octoKit, step: logger.step.bind(logger) }),
      { group: false, isSuccess: () => !process.exitCode }
    );
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    logger.error(message, name);
    core.setFailed(message);
  } finally {
    logger.item('Action', name);
    logger.item('Duration', formatDuration(performance.now() - started));
    logger.item('Status', process.exitCode ? 'failed' : 'passed', true);
  }
}
