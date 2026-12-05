import { runAction } from '../utils/action.js';
import { runCommand } from '../utils/cmd.js';

runAction('Shell Command', async ({ core, step, logger, style, summary, utils }) => {
  const { getInputs, setOutputs } = utils;
  const inputs = getInputs({
    command: { required: true },
    shell: { default: '/bin/bash' },
    title: { default: 'Shell command' },
  });

  logger.banner(inputs.title, `Shell: ${inputs.shell}`);

  const result = await step(inputs.title, async () => {
    logger.item('Shell', inputs.shell);
    logger.item('Command', style.cyan(inputs.command), true);

    const execResult = await runCommand(inputs.command, inputs.shell);

    logger.item('Exit code', execResult.exitCode);
    logger.item('Duration', `${execResult.durationMs}ms`, true);

    return execResult;
  }, { isSuccess: result => result.exitCode === 0 });

  setOutputs({
    'exit-code': result.exitCode,
    'duration-ms': result.durationMs,
  });

  await summary
    .heading(inputs.title, 3)
    .kv({
      Status: result.exitCode === 0 ? '✅ Success' : `❌ Failed (${result.exitCode})`,
      'Exit code': result.exitCode,
      Duration: result.durationMs < 1000 ? `${result.durationMs} ms` : `${(result.durationMs / 1000).toFixed(2)} s`,
      Shell: inputs.shell,
    })
    .write();

  if (result.exitCode !== 0) {
    const failMessage = `${inputs.title} failed with exit code ${result.exitCode}`;
    logger.error(failMessage, inputs.title);
    core.setFailed(failMessage);
    return;
  }

  logger.success(`${inputs.title} completed in ${style.bold(`${result.durationMs}ms`)}`);
});
