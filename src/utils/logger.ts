import * as process from 'node:process';
import { JsonAdapter, PlainAdapter } from './log-adapters.js';
export { JsonAdapter, PlainAdapter, MemoryAdapter } from './log-adapters.js';

const IS_GITHUB_ACTIONS = process.env.GITHUB_ACTIONS === 'true';
const IS_TTY = Boolean(process.stdout.isTTY);
const FORCE_COLOR = process.env.FORCE_COLOR !== '0';

const ANSI = {
  reset: '\x1b[0m',
  bold: '\x1b[1m',
  dim: '\x1b[2m',
  italic: '\x1b[3m',
  black: '\x1b[30m',
  white: '\x1b[97m',
  cyan: '\x1b[36m',
  green: '\x1b[32m',
  yellow: '\x1b[33m',
  red: '\x1b[31m',
  magenta: '\x1b[35m',
  gray: '\x1b[90m',
  bgCyan: '\x1b[46m',
  bgGreen: '\x1b[42m',
  bgYellow: '\x1b[43m',
  bgRed: '\x1b[41m',
  bgMagenta: '\x1b[45m',
  bgBlue: '\x1b[44m',
  bgGray: '\x1b[100m',
} as const;

type StyleFn = (text: string) => string;

const paint = (codes: string): StyleFn =>
  FORCE_COLOR ? (text: string) => `${codes}${text}${ANSI.reset}` : (text: string) => text;

export const style = {
  bold: paint(ANSI.bold),
  dim: paint(ANSI.dim),
  cyan: paint(ANSI.cyan),
  green: paint(ANSI.green),
  yellow: paint(ANSI.yellow),
  red: paint(ANSI.red),
  magenta: paint(ANSI.magenta),
  gray: paint(ANSI.gray),
  badgeVite: paint(`${ANSI.bgMagenta}${ANSI.white}${ANSI.bold}`),
  badgeInfo: paint(`${ANSI.bgCyan}${ANSI.black}${ANSI.bold}`),
  badgeStep: paint(`${ANSI.bgBlue}${ANSI.white}${ANSI.bold}`),
  badgeSuccess: paint(`${ANSI.bgGreen}${ANSI.black}${ANSI.bold}`),
  badgeWarn: paint(`${ANSI.bgYellow}${ANSI.black}${ANSI.bold}`),
  badgeError: paint(`${ANSI.bgRed}${ANSI.white}${ANSI.bold}`),
  badgeMuted: paint(`${ANSI.bgGray}${ANSI.white}${ANSI.bold}`),
};

function stripAnsi(str: string): string {
  return str.replace(/\x1b\[[0-9;]*m/g, '');
}

function getTerminalWidth(): number {
  const cols = process.stdout.columns;
  if (typeof cols === 'number' && cols > 20) {
    return Math.min(cols, 120);
  }
  return 80;
}

export function formatDuration(ms: number): string {
  if (ms < 1000) return `${Math.round(ms)}ms`;
  return `${(ms / 1000).toFixed(2)}s`;
}

function escapeGitHubCommandValue(value: string): string {
  return value.replace(/%/g, '%25').replace(/\r/g, '%0D').replace(/\n/g, '%0A');
}

const SPINNER_FRAMES = ['⠋', '⠙', '⠹', '⠸', '⠼', '⠴', '⠦', '⠧', '⠇', '⠏'];

export type LogEvent =
  | { type: 'banner'; title: string; subtitle?: string | undefined; depth: number }
  | { type: 'step:start'; title: string; depth: number }
  | { type: 'step:complete'; title: string; depth: number; durationMs: number; success: boolean }
  | { type: 'message'; level: 'info' | 'success' | 'warn' | 'error' | 'debug'; message: string; detail?: string | undefined; depth: number }
  | { type: 'item'; key: string; value: string | number | boolean; depth: number };

export interface LogAdapter {
  event?(event: LogEvent): void;
  transient?(line: string): void;
  finishTransient?(line: string): void;
  write(line: string): void;
  group(title: string): void;
  endGroup(): void;
}

export const defaultLogAdapter: LogAdapter = {
  transient: (line) => { process.stdout.write(line); },
  finishTransient: (line) => { process.stdout.write(line); },
  write: (line) => { process.stdout.write(`${line}\n`); },
  group: (title) => { process.stdout.write(`::group::${escapeGitHubCommandValue(title)}\n`); },
  endGroup: () => { process.stdout.write('::endgroup::\n'); },
};

export type LogTheme = typeof style;

export const plainTheme: LogTheme = Object.fromEntries(
  Object.keys(style).map((key) => [key, (text: string) => text])
) as LogTheme;

export function resolveLogTheme(name = process.env.ROD_LOG_THEME): LogTheme {
  return name === 'plain' || name === 'monochrome' ? plainTheme : style;
}

export class Logger {
  constructor(
    private adapter: LogAdapter = defaultLogAdapter,
    private theme: LogTheme = style
  ) {}

  configure(options: { adapter?: LogAdapter; theme?: Partial<LogTheme> }): void {
    if (options.adapter) this.adapter = options.adapter;
    if (options.theme) this.theme = { ...this.theme, ...options.theme };
  }

  private depth = 0;
  private counts = { passed: 0, failed: 0 };

  resetStats(): void {
    this.counts = { passed: 0, failed: 0 };
  }

  getStats() {
    return { ...this.counts, total: this.counts.passed + this.counts.failed };
  }

  private getIndent(isLast = false): string {
    if (this.depth <= 0) return '';
    const parentGuides = this.theme.gray('│  ').repeat(Math.max(0, this.depth - 1));
    const branch = this.theme.gray(isLast ? '└─ ' : '├─ ');
    return `${parentGuides}${branch}`;
  }

  private getContinuationIndent(): string {
    if (this.depth <= 0) return '  ';
    return this.theme.gray('│  ').repeat(this.depth);
  }

  private write(line: string): void {
    this.adapter.write(line);
  }

  banner(title: string, subtitle?: string): void {
    this.adapter.event?.({ type: 'banner', title, subtitle, depth: this.depth });
    const badge = this.theme.badgeVite(` ⚡ ${title.toUpperCase()} `);
    const meta = subtitle ? ` ${this.theme.dim(subtitle)}` : '';

    if (IS_GITHUB_ACTIONS) {
      this.write(`\n  ${this.theme.dim('→')} ${badge}${meta}`);
      return;
    }

    const width = getTerminalWidth();
    const line = this.theme.magenta('═'.repeat(width));

    this.write('');
    this.write(line);
    this.write(`${badge}${meta}`);
    this.write(line);
  }

  divider(label?: string, char = '─'): void {
    const width = getTerminalWidth();
    const indentOffset = this.depth * 3;
    const availableWidth = Math.max(10, width - indentOffset);
    const prefix = this.depth > 0 ? this.theme.gray('│  ').repeat(this.depth) : '';

    if (!label) {
      this.write(`${prefix}${this.theme.gray(char.repeat(availableWidth))}`);
      return;
    }

    const cleanLabel = ` ${label} `;
    const labelLen = stripAnsi(cleanLabel).length;
    const remaining = Math.max(4, availableWidth - labelLen);
    const leftLen = 2;
    const rightLen = Math.max(2, remaining - leftLen);

    const line = `${this.theme.gray(char.repeat(leftLen))}${this.theme.cyan(this.theme.bold(cleanLabel))}${this.theme.gray(char.repeat(rightLen))}`;
    this.write(`${prefix}${line}`);
  }

  info(message: string, detail?: string): void {
    this.adapter.event?.({ type: 'message', level: 'info', message, detail, depth: this.depth });
    const badge = this.depth === 0 ? `${this.theme.badgeInfo(' INFO ')} ` : '';
    const extra = detail ? ` ${this.theme.dim(detail)}` : '';
    this.write(`${this.getIndent()}${badge}${message}${extra}`);
  }

  success(message: string, detail?: string): void {
    this.adapter.event?.({ type: 'message', level: 'success', message, detail, depth: this.depth });
    const badge = this.depth === 0 ? `${this.theme.badgeSuccess(' DONE ')} ` : `${this.theme.green('✔')} `;
    const extra = detail ? ` ${this.theme.dim(detail)}` : '';
    this.write(`${this.getIndent(true)}${badge}${this.theme.green(message)}${extra}`);
  }

  warn(message: string, title?: string): void {
    this.adapter.event?.({ type: 'message', level: 'warn', message, detail: title, depth: this.depth });
    if (IS_GITHUB_ACTIONS) {
      const titleProp = title ? ` title=${escapeGitHubCommandValue(title)}` : '';
      this.write(`::warning${titleProp}::${escapeGitHubCommandValue(message)}`);
      return;
    }
    const badge = `${this.theme.badgeWarn(' WARN ')} `;
    this.write(`${this.getIndent()}${badge}${this.theme.yellow(message)}`);
  }

  error(message: string, title?: string): void {
    this.adapter.event?.({ type: 'message', level: 'error', message, detail: title, depth: this.depth });
    if (IS_GITHUB_ACTIONS) {
      const titleProp = title ? ` title=${escapeGitHubCommandValue(title)}` : '';
      this.write(`::error${titleProp}::${escapeGitHubCommandValue(message)}`);
      return;
    }
    const badge = `${this.theme.badgeError(' FAIL ')} `;
    this.write(`${this.getIndent(true)}${badge}${this.theme.red(message)}`);
  }

  debug(message: string): void {
    this.adapter.event?.({ type: 'message', level: 'debug', message, depth: this.depth });
    if (IS_GITHUB_ACTIONS) {
      this.write(`::debug::${escapeGitHubCommandValue(message)}`);
      return;
    }
    if (process.env.RUNNER_DEBUG === '1' || process.env.DEBUG) {
      this.write(`${this.getContinuationIndent()}${this.theme.badgeMuted(' DEBUG ')} ${this.theme.dim(message)}`);
    }
  }

  item(key: string, value: string | number | boolean, isLast = false): void {
    this.adapter.event?.({ type: 'item', key, value, depth: this.depth });
    const formattedValue =
      typeof value === 'boolean'
        ? value
          ? this.theme.green('true')
          : this.theme.gray('false')
        : this.theme.cyan(String(value));

    this.write(`${this.getIndent(isLast)}${this.theme.dim(`${key}:`)} ${formattedValue}`);
  }

  async step<T>(title: string, fn: () => Promise<T> | T, options?: { group?: boolean; isSuccess?: (result: T) => boolean }): Promise<T> {
    const start = performance.now();
    this.adapter.event?.({ type: 'step:start', title, depth: this.depth });
    const useGitHubGroup = IS_GITHUB_ACTIONS && this.depth === 0 && (options?.group ?? true);

    if (useGitHubGroup) {
      this.adapter.group(title);
    }

    if (this.depth === 0) {
      if (!IS_GITHUB_ACTIONS) {
        this.divider(title);
      }
    } else {
      this.write(`${this.getIndent()}${this.theme.badgeStep(' STEP ')} ${this.theme.bold(title)}`);
    }

    const depth = this.depth;
    this.depth++;
    let succeeded = false;
    try {
      const result = await fn();
      succeeded = options?.isSuccess?.(result) ?? true;
      return result;
    } finally {
      this.depth = depth;
      const durationMs = performance.now() - start;
      const elapsed = formatDuration(durationMs);
      this.counts[succeeded ? 'passed' : 'failed']++;
      try {
        this.adapter.event?.({ type: 'step:complete', title, depth, durationMs, success: succeeded });
        const badge = succeeded
          ? depth === 0 ? this.theme.badgeSuccess(' PASS ') : this.theme.green('✔')
          : this.theme.badgeError(' FAIL ');
        const label = succeeded ? this.theme.bold(title) : this.theme.red(title);
        this.write(`${this.getIndent(true)}${badge} ${label} ${this.theme.dim(`(${elapsed})`)}`);
      } finally {
        if (useGitHubGroup) this.adapter.endGroup();
      }
    }
  }

  async spin<T>(label: string, fn: () => Promise<T>): Promise<T> {
    const start = performance.now();
    const indent = this.getIndent();

    if (!IS_TTY || IS_GITHUB_ACTIONS || !this.adapter.transient || !this.adapter.finishTransient) {
      this.write(`${indent}${this.theme.cyan('◌')} ${label}${this.theme.dim('...')}`);
      try {
        const result = await fn();
        const elapsed = formatDuration(performance.now() - start);
        this.write(`${indent}${this.theme.green('●')} ${label} ${this.theme.dim(`(${elapsed})`)}`);
        return result;
      } catch (error) {
        const elapsed = formatDuration(performance.now() - start);
        this.write(`${indent}${this.theme.red('✖')} ${label} ${this.theme.dim(`(${elapsed})`)}`);
        throw error;
      }
    }

    let frameIndex = 0;
    const timer = setInterval(() => {
      const frame = this.theme.cyan(SPINNER_FRAMES[frameIndex % SPINNER_FRAMES.length]);
      const elapsed = this.theme.dim(formatDuration(performance.now() - start));
      this.adapter.transient?.(`\r\x1b[2K${indent}${frame} ${label} ${elapsed}`);
      frameIndex++;
    }, 80);

    try {
      const result = await fn();
      clearInterval(timer);
      const elapsed = this.theme.dim(`(${formatDuration(performance.now() - start)})`);
      this.adapter.finishTransient?.(`\r\x1b[2K${indent}${this.theme.green('✔')} ${label} ${elapsed}\n`);
      return result;
    } catch (error) {
      clearInterval(timer);
      const elapsed = this.theme.dim(`(${formatDuration(performance.now() - start)})`);
      this.adapter.finishTransient?.(`\r\x1b[2K${indent}${this.theme.red('✖')} ${label} ${elapsed}\n`);
      throw error;
    }
  }
}

export function resolveLogAdapter(mode = process.env.ROD_LOG_FORMAT): LogAdapter {
  switch (mode) {
    case 'json':
      return new JsonAdapter();
    case 'plain':
      return new PlainAdapter();
    default:
      return defaultLogAdapter;
  }
}

export const logger = new Logger(resolveLogAdapter(), resolveLogTheme());
