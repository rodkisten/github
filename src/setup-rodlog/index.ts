import { chmodSync, mkdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, dirname, join } from 'node:path';
import { runAction } from '../utils/action.js';
import { resolveRodlog } from '../utils/rodlog.js';

function installFallbackScript(targetPath: string): void {
  const fallbackScript = `#!/usr/bin/env node
const { spawnSync } = require('node:child_process');

const args = process.argv.slice(2);
const dashDashIndex = args.indexOf('--');
const commandArgs = dashDashIndex !== -1 ? args.slice(dashDashIndex + 1) : args;

if (commandArgs.length === 0) {
  console.warn('[rodlog-fallback] Nenhum comando encontrado após "--".');
  process.exit(0);
}

const [command, ...cmdArgs] = commandArgs;
const result = spawnSync(command, cmdArgs, {
  stdio: 'inherit',
  shell: process.platform === 'win32',
});

if (result.error) {
  console.error(\`[rodlog-fallback] Erro ao executar "\${command}": \${result.error.message}\`);
  process.exit(1);
}

process.exit(result.status ?? 1);
`;

  writeFileSync(targetPath, fallbackScript, 'utf8');
  chmodSync(targetPath, 0o755);
}


runAction('Setup rodlog', async ({ core, utils, logger }) => {
  const inputs = utils.getInputs({
    'release-base': { default: 'https://rodkisten.github.io/rodlog/releases' },
  });
  const base = inputs['release-base'].replace(/\/$/, '');
  const binary = await resolveRodlog(base);
  let target = binary;
  if (!target) {
    const dir = join(process.env.RUNNER_TEMP || tmpdir(), 'rodlog-fallback');
    mkdirSync(dir, { recursive: true });
    target = join(dir, 'rodlog');
    installFallbackScript(target);
    logger.warn('Using transparent Rodlog fallback');
  }
  core.addPath(dirname(target));
  utils.setOutputs({ binary: target, fallback: String(!binary) });
  if (binary) core.setOutput('cache-key', `rodlog-v2-${process.env.RUNNER_OS}-${process.env.RUNNER_ARCH}-${basename(dirname(binary))}`);
});
