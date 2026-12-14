import { describe, expect, it, vi } from 'vitest';
import { commitViaGitDatabase, type Octokit } from '../src/utils/git.js';

const base = 'a'.repeat(40);
const advanced = 'b'.repeat(40);
const candidate = 'c'.repeat(40);

function fixture(heads: Array<string | undefined>) {
  const getRef = vi.fn(async () => {
    const sha = heads.shift();
    if (!sha) throw Object.assign(new Error('missing'), { status: 404 });
    return { data: { object: { sha } } };
  });
  const git = {
    getRef,
    createRef: vi.fn(),
    getCommit: vi.fn(async () => ({ data: { tree: { sha: base } } })),
    createBlob: vi.fn(async () => ({ data: { sha: base } })),
    createTree: vi.fn(async () => ({ data: { sha: base } })),
    createCommit: vi.fn(async () => ({ data: { sha: candidate } })),
    updateRef: vi.fn(async () => ({})),
  };
  const api = { rest: { git } } as unknown as Octokit;
  const run = () => commitViaGitDatabase(api, {
    owner: 'owner', repo: 'repo', branch: 'main', base: 'main',
    message: 'format', authorName: 'Bot', authorEmail: 'bot@example.com',
    expectedHeadSha: base, files: [{ path: 'file.ts', content: 'export {};' }],
  });
  return { git, run };
}

describe('Aegis expected HEAD', () => {
  it('rejects a stale checkout before creating objects', async () => {
    const { git, run } = fixture([advanced]);
    await expect(run()).rejects.toThrow('HEAD_MISMATCH');
    expect(git.createBlob).not.toHaveBeenCalled();
    expect(git.updateRef).not.toHaveBeenCalled();
  });
  it('never recreates a deleted guarded branch', async () => {
    const { git, run } = fixture([undefined]);
    await expect(run()).rejects.toThrow('BRANCH_DELETED');
    expect(git.createRef).not.toHaveBeenCalled();
  });
  it('rejects an advance during candidate preparation', async () => {
    const { git, run } = fixture([base, advanced]);
    await expect(run()).rejects.toThrow('HEAD_MISMATCH');
    expect(git.updateRef).not.toHaveBeenCalled();
  });
  it('publishes an unchanged HEAD without force', async () => {
    const { git, run } = fixture([base, base]);
    await expect(run()).resolves.toMatchObject({ sha: candidate, createdBranch: false });
    expect(git.updateRef).toHaveBeenCalledWith(expect.objectContaining({ force: false, sha: candidate }));
  });
});
