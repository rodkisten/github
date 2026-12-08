import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

export type LineRange = readonly [number, number];
type Hunk = { oldStart: number; oldCount: number; newStart: number; newCount: number };

function hunks(diff: string): Hunk[] {
  return [...diff.matchAll(/^@@ -(\d+)(?:,(\d+))? \+(\d+)(?:,(\d+))? @@/gm)].map((m) => ({
    oldStart: Number(m[1]), oldCount: Number(m[2] ?? 1),
    newStart: Number(m[3]), newCount: Number(m[4] ?? 1),
  }));
}

export function changedLineRanges(base: string, path: string): LineRange[] {
  const diff = execFileSync('git',
    ['diff', '--no-ext-diff', '--no-color', '--unified=0', base + '...HEAD', '--', path],
    { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
  return hunks(diff).filter((h) => h.newCount > 0).map(
    (h): LineRange => [h.newStart, h.newStart + h.newCount - 1]);
}

function formatterHunks(before: string, after: string): Hunk[] {
  if (before === after) return [];
  const dir = mkdtempSync(join(tmpdir(), 'rod-format-'));
  try {
    const a = join(dir, 'before');
    const b = join(dir, 'after');
    writeFileSync(a, before);
    writeFileSync(b, after);
    let diff: string;
    try {
      diff = execFileSync('git',
        ['diff', '--no-index', '--no-ext-diff', '--no-color', '--unified=0', '--', a, b],
        { encoding: 'utf8', maxBuffer: 32 * 1024 * 1024 });
    } catch (error) {
      const failure = error as Error & { status?: number; stdout?: Buffer | string };
      if (failure.status !== 1) throw error;
      diff = String(failure.stdout ?? '');
    }
    const result = hunks(diff);
    if (result.length === 0) throw new Error('Cannot safely map formatter changes');
    return result;
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

export function selectAllowedFormatting(before: string, after: string, ranges: readonly LineRange[]) {
  if (before === after) return { content: before, applied: 0, ignored: 0 };
  // Keep formatter hunks atomic: equal line counts do not imply independent edits.
  const originalLines = before.split('\n');
  const formattedLines = after.split('\n');
  const all = formatterHunks(before, after).flatMap((h): Hunk[] => {
    if (h.oldCount !== h.newCount || h.oldCount < 2) return [h];
    const parts = Array.from({ length: h.oldCount }, (_, i) => ({
      oldStart: h.oldStart + i, oldCount: 1,
      newStart: h.newStart + i, newCount: 1,
    }));
    // Only split pure trailing horizontal whitespace removal.
    return parts.every((p) => originalLines[p.oldStart - 1].replace(/[ \t]+$/, '') === formattedLines[p.newStart - 1]) ? parts : [h];
  });
  const accepted = all.filter((h) => ranges.some(([start, end]) =>
    h.oldCount === 0
      ? (h.oldStart >= start && h.oldStart <= end) ||
        (h.oldStart + 1 >= start && h.oldStart + 1 <= end)
      : h.oldStart >= start && h.oldStart + h.oldCount - 1 <= end));
  const ignored = all.length - accepted.length;
  if (accepted.length === 0) return { content: before, applied: 0, ignored };
  if (ignored === 0) return { content: after, applied: accepted.length, ignored: 0 };
  for (const h of accepted.reverse()) {
    originalLines.splice(h.oldCount === 0 ? h.oldStart : h.oldStart - 1, h.oldCount,
      ...formattedLines.slice(h.newStart - 1, h.newStart - 1 + h.newCount));
  }
  return { content: originalLines.join('\n'), applied: accepted.length, ignored };
}

/** Reject partial projections for languages with structurally dependent edits. */
export function selectSafeFormatting(path: string, before: string, after: string, ranges: readonly LineRange[]) {
  const result = selectAllowedFormatting(before, after, ranges);
  if (/\.[cm]?[jt]sx?$/.test(path) && result.applied && result.ignored) {
    return { content: before, applied: 0, ignored: result.applied + result.ignored };
  }
  return result;
}
