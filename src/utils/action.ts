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
  logger.resetStats();
  const started = performance.now();
  logger.info(`Starting ${name}`);
  try {
    await fn({
      core,
      logger,
      utils,
      cmd,
      style,
      summary,
      git,
      octoKit,
      step: logger.step.bind(logger),
    });
  } catch (error: unknown) {
    const message = error instanceof Error ? error.message : String(error);
    logger.error(message, name);
    core.setFailed(message);
  } finally {
    const stats = logger.getStats();
    logger.divider('Execution summary');
    logger.item('Action', name);
    logger.item('Steps', stats.total);
    logger.item('Passed', stats.passed);
    logger.item('Failed', stats.failed);
    logger.item('Duration', formatDuration(performance.now() - started));
    logger.item('Status', process.exitCode ? 'failed' : 'passed', true);
  }
}
