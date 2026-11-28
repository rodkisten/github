import { execFileSync } from 'node:child_process';
import { cp, mkdir, mkdtemp, readFile, readdir, lstat, realpath, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve, relative, isAbsolute } from 'node:path';
import { runAction } from '../utils/action.js';

runAction('Retain federated modules', async ({ utils, logger }) => {
  const input = utils.getInputs({
    module: { required: true },
    lane: { default: 'main' },
    sha: { required: true },
    destination: { required: true },
    count: { default: '2' },
    token: { required: true, secret: true },
  });
  const count = Number(input.count);
  if (!/^[a-z][a-z0-9-]{0,39}$/.test(input.module) ||
      !/^(main|pr[1-9][0-9]*)$/.test(input.lane) ||
      !/^[a-f0-9]{40}$/.test(input.sha) ||
      !Number.isInteger(count) || count < 0 || count > 5) {
    throw new Error('Invalid retention context');
  }
  const root = await realpath(process.env.GITHUB_WORKSPACE || process.cwd());
  const dest = await realpath(resolve(root, input.destination));
  const rel = relative(root, dest);
  if (!rel || rel === '..' || rel.startsWith('../') || isAbsolute(rel)) {
    throw new Error('Destination must be inside workspace');
  }
  const repo = process.env.GITHUB_REPOSITORY || '';
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) throw new Error('Invalid repository');
  const prefix = `${input.module}-${input.lane}-module-`;
  const retained: string[] = [];
  if (count === 0) {
    utils.setOutputs({ retained });
    return;
  }
  const gh = (args: string[]) => execFileSync('gh', args, {
    encoding: 'utf8',
    env: { ...process.env, GH_TOKEN: input.token },
    maxBuffer: 16 * 1024 * 1024,
  });
  const pages = JSON.parse(gh(['api', '--paginate', '--slurp',
    `repos/${repo}/actions/artifacts?per_page=100`])) as Array<{
      artifacts: Array<{ id: number; name: string; expired: boolean; created_at: string }>;
    }>;
  const candidates = pages.flatMap(page => page.artifacts)
    .filter(item => !item.expired && item.name.startsWith(prefix) &&
      /^[a-f0-9]{40}$/.test(item.name.slice(prefix.length)) &&
      !item.name.endsWith(input.sha))
    .sort((a, b) => b.created_at.localeCompare(a.created_at));
  for (const item of candidates) {
    if (retained.length >= count) break;
    const sha = item.name.slice(prefix.length);
    if (retained.includes(sha)) continue;
    const temp = await mkdtemp(join(tmpdir(), 'rod-module-'));
    try {
      execFileSync('gh', ['run', 'download', '--repo', repo, '--name', item.name,
        '--dir', temp], { env: { ...process.env, GH_TOKEN: input.token }, stdio: 'pipe' });
      const source = join(temp, input.module, sha);
      let bytes = 0;
      let entries = 0;
      async function inspect(dir: string): Promise<void> {
        for (const entry of await readdir(dir)) {
          const path = join(dir, entry);
          const stat = await lstat(path);
          if (++entries > 1000 || stat.isSymbolicLink() ||
              (!stat.isDirectory() && !stat.isFile())) throw new Error('Unsafe module archive');
          if (stat.isDirectory()) await inspect(path);
          else if ((bytes += stat.size) > 100 * 1024 * 1024) throw new Error('Module archive too large');
        }
      }
      await inspect(source);
      const discovery = JSON.parse(await readFile(join(source, 'rod-module.json'), 'utf8'));
      if (discovery.id !== input.module || (discovery.gitSha ?? discovery.sha) !== sha) {
        throw new Error('Archive identity mismatch');
      }
      await readFile(join(source, 'mf-manifest.json'));
      const target = join(dest, 'modules', input.module, sha);
      await mkdir(target, { recursive: true });
      await cp(source, target, { recursive: true, force: false, errorOnExist: true });
      retained.push(sha);
      logger.info(`Retained ${input.module} · ${sha.slice(0, 8)} · ${input.lane}`);
    } finally {
      await rm(temp, { recursive: true, force: true });
    }
  }
  utils.setOutputs({ retained });
});
