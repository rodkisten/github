import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile, rename, chmod } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { randomUUID } from 'node:crypto';
import { restoreCache, saveCache, isFeatureAvailable } from '@actions/cache';
import { spawnSync } from 'node:child_process';

const mirror = 'https://rodkisten.github.io/rodlog/releases';
const digest = (data: Buffer) => createHash('sha256').update(data).digest('hex');
let pending: Promise<string | undefined> | undefined;

async function download(url: string): Promise<Buffer> {
  const response = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(15000) });
  if (!response.ok) throw new Error(`Rodlog HTTP ${response.status}`);
  return Buffer.from(await response.arrayBuffer());
}

async function install(base = mirror): Promise<string | undefined> {
  if (process.env.GITHUB_ACTIONS !== 'true' || process.env.RODLOG_DISABLED === '1') return;
  const os = process.platform;
  const arch = process.arch === 'x64' ? 'amd64' : process.arch === 'arm64' ? 'arm64' : undefined;
  if (!arch || !['linux', 'darwin'].includes(os)) return;
  if (new URL(base).protocol !== 'https:') throw new Error('Rodlog mirror must use HTTPS');
  const name = `rodlog_${os}_${arch}`;
  const checksums = (await download(`${base}/checksums.txt`)).toString('utf8');
  const hash = checksums.split(/\r?\n/).map(line => line.trim().split(/\s+/))
    .find(([hash, file]) => /^[a-f0-9]{64}$/i.test(hash) && file === name)?.[0]?.toLowerCase();
  if (!hash) throw new Error('Missing Rodlog checksum');
  const dir = join(process.env.RUNNER_TOOL_CACHE || process.env.RUNNER_TEMP || tmpdir(), 'rodlog', name, hash);
  const target = join(dir, 'rodlog');
  const key = `rodlog-v3-${os}-${arch}-${hash}`;
  const remote = process.env.RODLOG_REMOTE_CACHE !== '0' && isFeatureAvailable();
  let cached = await readFile(target).catch(() => undefined);
  if (!cached && remote) {
    try {
      await restoreCache([target], key);
      cached = await readFile(target).catch(() => undefined);
    } catch (error) {
      console.warn(`Rodlog cache restore unavailable: ${String(error)}`);
    }
  }
  if (cached && digest(cached) === hash) {
    await chmod(target, 0o755);
    return target;
  }
  const binary = await download(`${base}/${name}`);
  if (digest(binary) !== hash) throw new Error('Rodlog checksum mismatch');
  await mkdir(dir, { recursive: true });
  const stage = join(dir, randomUUID());
  await writeFile(stage, binary, { mode: 0o755 });
  await rename(stage, target);
  if (remote) {
    try {
      await saveCache([target], key);
    } catch (error) {
      console.warn(`Rodlog cache save unavailable: ${String(error)}`);
    }
  }
  return target;
}

/** Resolve once per action process; failure leaves native execution available. */
export function resolveRodlog(base = mirror): Promise<string | undefined> {
  return pending ??= install(base).then(binary => {
    if (!binary) return undefined;
    const probe = spawnSync(binary, ['exec', '--mode=transform', '--', '/bin/sh', '-c', 'exit 0'], { timeout: 5000, encoding: 'utf8' });
    if (probe.error || probe.status !== 0) throw new Error(`Rodlog execution probe failed: ${probe.error?.message ?? probe.stderr ?? probe.status}`);
    return binary;
  }).catch(error => {
    console.warn(`::warning::Rodlog unavailable; using native execution: ${String(error)}`);
    return undefined;
  });
}
