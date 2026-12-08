import { createHash } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { describe, expect, it, vi } from 'vitest';

// The isolated runner may mount temporary storage noexec. Mock only the
// execution probe; checksum, cache and download behavior remain real.
vi.mock('node:child_process', async (importOriginal) => ({
  ...await importOriginal<typeof import('node:child_process')>(),
  spawnSync: vi.fn(() => ({ status: 0, error: undefined })),
}));

describe.skipIf(process.platform !== 'linux' && process.platform !== 'darwin')('Rodlog cache', () => {
  it('reuses verified bytes and downloads a changed release', async () => {
    const dir = await mkdtemp(tmpdir() + '/rodlog-test-');
    const name = 'rodlog_' + process.platform + '_' + (process.arch === 'x64' ? 'amd64' : 'arm64');
    let binary = '#!/bin/sh\nexit 0\n';
    const fetcher = vi.fn(async (url: string) => new Response(url.endsWith('checksums.txt')
      ? createHash('sha256').update(binary).digest('hex') + '  ' + name
      : binary));
    vi.stubEnv('GITHUB_ACTIONS', 'true');
    vi.stubEnv('RUNNER_TOOL_CACHE', dir);
    vi.stubEnv('RODLOG_DISABLED', '0');
    vi.stubGlobal('fetch', fetcher);
    try {
      vi.resetModules();
      const first = await (await import('../src/utils/rodlog.js')).resolveRodlog();
      expect(first).toBeTruthy();
      expect(fetcher).toHaveBeenCalledTimes(2);
      vi.resetModules();
      expect(await (await import('../src/utils/rodlog.js')).resolveRodlog()).toBe(first);
      expect(fetcher).toHaveBeenCalledTimes(3);
      binary += '# new release\n';
      vi.resetModules();
      const next = await (await import('../src/utils/rodlog.js')).resolveRodlog();
      expect(next).toBeTruthy();
      expect(next).not.toBe(first);
      expect(fetcher).toHaveBeenCalledTimes(5);
    } finally {
      vi.unstubAllEnvs();
      vi.unstubAllGlobals();
      await rm(dir, { recursive: true, force: true });
    }
  });
});
