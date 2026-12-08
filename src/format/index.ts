import { existsSync, lstatSync, readFileSync, writeFileSync } from 'node:fs';
import { extname } from 'node:path';
import type { ActionContext } from '../utils/action.js';
import { listChangedFiles, listTrackedFiles } from '../utils/git.js';
import { logger } from '../utils/logger.js';
import { execute } from '../utils/cmd.js';
import { shellDialect, shellTools } from './shell.js';
import { changedLineRanges, selectSafeFormatting } from './scoped.js';

export type Mode = 'check' | 'fix';
export type Scope = 'changed' | 'all';
export type FormatResult = {
  language: string;
  tool: string;
  files: number;
  status: 'ok' | 'failed' | 'skipped' | 'warning';
  detail?: string;
};

const groups: Record<string, string[]> = {
  oxfmt: [
    '.js', '.jsx', '.mjs', '.cjs', '.ts', '.tsx', '.mts', '.cts',
    '.json', '.jsonc', '.yaml', '.yml', '.css', '.scss', '.less',
    '.html', '.vue', '.md', '.mdx', '.graphql', '.gql', '.svelte', '.astro',
  ],
  go: ['.go'],
  rust: ['.rs'],
  python: ['.py'],
  shell: ['.sh', '.bash', '.zsh'],
};

export function listFiles(scope: Scope, base: string): string[] {
  return scope === 'all' ? listTrackedFiles() : listChangedFiles(base);
}

export function classify(file: string): string | undefined {
  const extension = extname(file).toLowerCase();
  return shellDialect(file)
    ? 'shell'
    : Object.entries(groups).find(([, extensions]) => extensions.includes(extension))?.[0];
}

async function runTool(
  tool: string,
  args: string[]
): Promise<{ ok: boolean; detail?: string; missing: boolean }> {
  const result = await execute(tool, args);
  return {
    ok: result.ok,
    detail: (result.stderr || result.stdout).slice(-2500),
    missing: result.missing,
  };
}

// Only a successful JSON diagnostic report may downgrade residual lint errors.
export function hasResidualLintDiagnostics(stdout: string, stderr: string, code: number | null): boolean {
  if (code !== 1 || stderr.trim()) return false;
  try {
    const report = JSON.parse(stdout);
    return Array.isArray(report.diagnostics) && report.diagnostics.length > 0 &&
      report.diagnostics.every((diagnostic: unknown) => {
        if (!diagnostic || typeof diagnostic !== 'object') return false;
        const item = diagnostic as Record<string, unknown>;
        return typeof item.message === 'string' && typeof item.code === 'string' &&
          typeof item.filename === 'string' && item.filename.length > 0;
      });
  } catch {
    return false;
  }
}

export async function formatFiles(
  files: string[],
  mode: Mode,
  lint: boolean
): Promise<FormatResult[]> {
  const results: FormatResult[] = [];

  for (const language of Object.keys(groups)) {
    const selected = files.filter((file) => classify(file) === language);
    if (!selected.length) continue;

    if (language === 'shell') {
      for (const file of selected) {
        for (const issue of await shellTools(file, mode, lint)) {
          results.push({
            language: issue.dialect,
            tool: issue.tool,
            files: 1,
            status: issue.status,
            detail: issue.detail,
          });
        }
      }
    } else if (language === 'oxfmt') {
      const formatter = process.env.ROD_OXFMT_BIN || 'node_modules/.bin/oxfmt';
      const oxlint = process.env.ROD_OXLINT_BIN || 'node_modules/.bin/oxlint';
      const config = process.env.ROD_OXFMT_CONFIG || 'node_modules/@rodkisten/code-standards/oxfmt.json';
      const js = selected.filter((file) => /\.[cm]?[jt]sx?$/.test(file));
      if (lint && js.length) {
        const checked = await execute(oxlint, [
          ...(mode === 'fix' ? ['--fix'] : []), '--format', 'json', ...js,
        ]);
        const residual = mode === 'fix' && !checked.missing &&
          hasResidualLintDiagnostics(checked.stdout, checked.stderr, checked.code);
        results.push({
          language: 'javascript',
          tool: 'oxlint',
          files: js.length,
          status: checked.ok ? 'ok' : residual ? 'warning' : 'failed',
          detail: checked.ok ? undefined : (checked.stderr || checked.stdout).slice(-2500),
        });
      }
      const check = await runTool(formatter, [
        ...(existsSync(config) ? ['-c', config] : []),
        ...(mode === 'check' ? ['--check'] : []),
        ...selected,
      ]);
      const spacing = process.env.ROD_SPACING_CLI;
      if (check.ok && spacing && js.length) {
        const spaced = await runTool(process.execPath, [spacing, ...(mode === 'check' ? ['--check'] : []), ...js]);
        results.push({ language: 'javascript', tool: 'statement-spacing', files: js.length, status: spaced.ok ? 'ok' : 'failed', detail: spaced.detail });
      }
      results.push({
        language,
        tool: 'oxfmt',
        files: selected.length,
        status: check.ok ? 'ok' : 'failed',
        detail: check.ok ? undefined : check.detail,
      });
    } else {
      const toolMap: Record<string, string> = {
        go: 'gofmt',
        rust: 'rustfmt',
        python: 'ruff',
      };
      const tool = toolMap[language]!;
      const args =
        language === 'go'
          ? mode === 'fix'
            ? ['-w', ...selected]
            : ['-l', ...selected]
          : language === 'rust'
            ? mode === 'fix'
              ? ['--emit', 'files', '--config', 'skip_children=true', ...selected]
              : ['--check', ...selected]
            : language === 'python'
              ? mode === 'fix'
                ? ['format', ...selected]
                : ['format', '--check', ...selected]
              : [];

      const checked = await runTool(tool, args);
      const ok = checked.ok && !(language === 'go' && mode === 'check' && checked.detail?.trim());
      results.push({
        language,
        tool,
        files: selected.length,
        status: checked.missing ? 'skipped' : ok ? 'ok' : 'failed',
        detail: ok ? undefined : checked.detail,
      });
    }
  }

  return results;
}


export async function formatScopedFiles(files: string[], mode: Mode, lint: boolean, scope: Scope, base: string) {
  const regular = files.filter((path) => existsSync(path) && lstatSync(path).isFile() && classify(path));
  const before = new Map(regular.map((path) => [path, readFileSync(path, 'utf8')]));
  if (scope === 'all') {
    const results = await formatFiles(regular, mode, lint);
    const changed = mode === 'fix'
      ? regular.filter((path) => before.get(path) !== readFileSync(path, 'utf8'))
      : [];
    return { results, changed };
  }
  const ranges = new Map(regular.map((path) => [path, changedLineRanges(base, path)]));
  const selected = regular.filter((path) => ranges.get(path)!.length > 0);
  let results: FormatResult[] = [];
  const changed: string[] = [];
  let applied = 0;
  let ignored = 0;
  try {
    results = await formatFiles(selected, 'fix', lint);
  } finally {
    for (const path of selected) {
      const original = before.get(path)!;
      const formatted = readFileSync(path, 'utf8');
      if (original === formatted) continue;
      try {
        const filtered = selectSafeFormatting(path, original, formatted, ranges.get(path)!);
        applied += filtered.applied;
        ignored += filtered.ignored;
        const content = mode === 'fix' ? filtered.content : original;
        if (content !== formatted) writeFileSync(path, content, 'utf8');
        if (mode === 'fix' && content !== original) changed.push(path);
      } catch (error) {
        writeFileSync(path, original, 'utf8');
        throw error;
      }
    }
  }
  if (ignored) results.push({
    language: 'git-diff', tool: 'diff-guard', files: selected.length,
    status: 'skipped', detail: String(ignored) + ' out-of-scope formatter hunks discarded',
  });
  if (mode === 'check' && applied) results.push({
    language: 'git-diff', tool: 'diff-guard', files: selected.length,
    status: 'failed', detail: String(applied) + ' changed-line formatting hunks need fixing',
  });
  logger.item('Diff formatting guard', String(applied) + ' allowed, ' + String(ignored) + ' ignored');
  return { results, changed };
}

export async function runFormatAction({ step, git, utils, logger, style, summary }: ActionContext): Promise<void> {
  const { getInputs, setOutputs } = utils;
  const inputs = await step('Load formatter configuration', () => getInputs({
    mode: { default: 'check' },
    scope: { default: 'diff' },
    base: { default: 'origin/main' },
    lint: { type: 'boolean', default: true },
    'results-file': { default: '' },
    'commit-files-path': { default: '' },
  }));

  const mode: Mode = inputs.mode === 'fix' ? 'fix' : 'check';
  const scope: Scope = inputs.scope === 'all' || inputs.scope === 'global' ? 'all' : 'changed';
  const base = inputs.base;

  logger.banner('Rod Universal Format', `${mode.toUpperCase()} · ${scope}`);

  const files = await step('Discover target files', () => {
    const discovered = listFiles(scope, base);
    logger.item('Scope', scope);
    logger.item('Base ref', base);
    logger.item('Files found', discovered.length, true);
    return discovered;
  });

  const { results, changed } = await step(`Format & lint (${files.length} file(s))`, async () => {
    const res = await logger.spin(
      `Executing formatters & linters (${mode})`,
      () => formatScopedFiles(files, mode, inputs.lint, scope, base)
    );
    for (const r of res.results) {
      logger.item(`${r.tool} (${r.language})`, `${r.status} · ${r.files} file(s)`);
    }
    return res;
  });

  const failed = results.filter((result) => result.status === 'failed');
  const skipped = results.filter((result) => result.status === 'skipped');
  const warnings = results.filter((result) => result.status === 'warning');
  const suggestedCommit = `style(format): normalize ${changed.length || files.length} files [skip ci]`;

  if (inputs['commit-files-path']) {
    writeFileSync(
      inputs['commit-files-path'],
      JSON.stringify(changed.map((path) => ({ path, content: readFileSync(path, 'utf8') })))
    );
    logger.item('Commit payload written to', inputs['commit-files-path']);
  }

  if (inputs['results-file']) {
    writeFileSync(inputs['results-file'], JSON.stringify(results, null, 2));
    logger.item('Results JSON written to', inputs['results-file'], true);
  }

  setOutputs({
    'changed-files': changed,
    'result-json': results,
    'suggested-commit': suggestedCommit,
  });

  await summary.publish(`🎨 Rod Format · ${mode.toUpperCase()}`, [
    {
      table: results.map((r) => ({
        Tool: r.tool,
        Language: r.language,
        Files: r.files,
        Result: r.status === 'ok' ? '✅ ok' : r.status === 'failed' ? '❌ failed' : '⚠️ skipped',
      })),
    },
    {
      text: `**Scope:** ${scope} · **Selected:** ${files.length} · **Changed:** ${changed.length}\n\nSuggested commit: \`${suggestedCommit}\``,
    },
    ...failed.map((r) => ({
      details: {
        summary: `❌ ${r.tool} diagnostics`,
        content: r.detail || 'Failed',
        codeLang: 'text',
      },
    })),
    ...warnings.map((r) => ({
      details: { summary: '⚠️ Residual lint diagnostics', content: r.detail || 'Manual correction required', codeLang: 'text' },
    })),
    ...skipped.map((r) => ({
      text: `⚠️ **${r.tool}:** ${r.detail || 'Unavailable'}`,
    })),
  ]);

  if (failed.length > 0) {
    throw new Error(`${failed.length} formatting/lint check(s) failed`);
  }

  logger.success(
    `Format check completed (${style.bold(`${changed.length} file(s) modified`)})`
  );
  logger.divider('', '═');
}

