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
      artifacts: Array<{ id: number; name: string; expired: boolean; created_at: string; workflow_run?: { id: number; repository_id: number; head_repository_id: number } }>;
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
    if (!item.workflow_run ||
        item.workflow_run.repository_id !== item.workflow_run.head_repository_id) continue;
    const run = JSON.parse(gh(['api', `repos/${repo}/actions/runs/${item.workflow_run.id}`]));
    if (input.lane === 'main') {
      if (run.head_branch !== 'main' || !['push', 'workflow_dispatch'].includes(run.event)) continue;
    } else {
      if (run.event !== 'pull_request' ||
          !run.pull_requests?.some((pr: { number: number }) => `pr${pr.number}` === input.lane)) continue;
    }
    const temp = await mkdtemp(join(tmpdir(), 'rod-module-'));
    try {
      const zip = join(temp, 'archive.zip');
      const archiveBytes = execFileSync('gh', ['api', `repos/${repo}/actions/artifacts/${item.id}/zip`], {
        env: { ...process.env, GH_TOKEN: input.token },
        maxBuffer: 100 * 1024 * 1024,
      });
      const { writeFile } = await import('node:fs/promises');
      await writeFile(zip, archiveBytes);
      const extracted = join(temp, 'extracted');
      execFileSync('python3', ['-c', [
        'import sys, zipfile, pathlib, stat',
        'archive, dest, slug, sha = sys.argv[1:]',
        'with zipfile.ZipFile(archive) as z:',
        '    entries = z.infolist()',
        '    assert len(entries) <= 1000',
        '    assert sum(e.file_size for e in entries) <= 100 * 1024 * 1024',
        '    seen = set()',
        '    for e in entries:',
        '        p = pathlib.PurePosixPath(e.filename)',
        '        assert not p.is_absolute() and ".." not in p.parts and chr(92) not in e.filename',
        '        assert p.parts[:2] == (slug, sha)',
        '        assert p not in seen',
        '        seen.add(p)',
        '        assert stat.S_IFMT(e.external_attr >> 16) in (0, stat.S_IFREG, stat.S_IFDIR)',
        '    z.extractall(dest)',
      ].join('\n'), zip, extracted, input.module, sha]);
      const source = join(extracted, input.module, sha);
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
      await mkdir(join(dest, 'modules', input.module), { recursive: true });
      // Reuse an immutable version only when its entire tree matches the archive.
      const existing = await lstat(target).catch((error: NodeJS.ErrnoException) => {
        if (error.code === 'ENOENT') return undefined;
        throw error;
      });
      async function compareTrees(left: string, right: string): Promise<void> {
        const a = await lstat(left);
        const b = await lstat(right);
        if (b.isSymbolicLink() || a.isDirectory() !== b.isDirectory() || a.isFile() !== b.isFile()) throw new Error('Existing module type mismatch');
        if (a.isDirectory()) {
          const names = (await readdir(left)).sort();
          if (JSON.stringify(names) !== JSON.stringify((await readdir(right)).sort())) throw new Error('Existing module entries mismatch');
          for (const name of names) await compareTrees(join(left, name), join(right, name));
        } else if (!a.isFile() || a.size !== b.size || !(await readFile(left)).equals(await readFile(right))) throw new Error('Existing module content mismatch');
      }
      if (existing) await compareTrees(source, target);
      else await cp(source, target, { recursive: true, force: false, errorOnExist: true });
      retained.push(sha);
      logger.info(`Retained ${input.module} · ${sha.slice(0, 8)} · ${input.lane}`);
    } finally {
      await rm(temp, { recursive: true, force: true });
    }
  }
  utils.setOutputs({ retained });
});
