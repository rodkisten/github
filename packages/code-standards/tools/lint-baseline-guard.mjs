import { spawnSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { BASELINE_FILE, readBaseline, parseBaseline } from './lint-baseline.mjs';

export function compareBaselineGrowth(previous, current) {
  return Object.entries(current)
    .filter(([key, count]) => count > (previous[key] ?? 0))
    .map(([fingerprint, count]) => ({
      fingerprint,
      previous: previous[fingerprint] ?? 0,
      current: count,
      added: count - (previous[fingerprint] ?? 0),
    }));
}

function git(args) {
  const result = spawnSync('git', args, {
    encoding: 'utf8',
    maxBuffer: 16 * 1024 * 1024,
  });

  if (result.error) throw result.error;

  if (result.status !== 0) {
    throw new Error(result.stderr || 'Git command failed');
  }

  return result.stdout;
}

export function guardBaseline(ref) {
  const sha = git([
    'rev-parse', '--verify', '--end-of-options',
    `${ref}^{commit}`,
  ]).trim();

  const prefix = git(['rev-parse', '--show-prefix']).trim();
  const path = `${prefix}${BASELINE_FILE}`;

  const files = git(['ls-tree', '--full-tree', '--name-only', sha, '--', path]);
  const current = existsSync(BASELINE_FILE)
    ? readBaseline(BASELINE_FILE)
    : {};

  let previous = {};

  if (files.trim()) {
    previous = parseBaseline(git(['show', `${sha}:${path}`]));
  }

  const growth = compareBaselineGrowth(previous, current);
  const added = growth.reduce((sum, entry) => sum + entry.added, 0);

  console.log(
    `Baseline guard · ${added} added · ${growth.length} fingerprints`,
  );

  for (const entry of growth.slice(0, 20)) {
    console.error(
      `${entry.fingerprint}: ${entry.previous} → ${entry.current}`,
    );
  }

  process.exitCode = growth.length ? 1 : 0;
}
