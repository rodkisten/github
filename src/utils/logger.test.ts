import { describe, expect, it } from 'vitest';
import { JsonAdapter, Logger, MemoryAdapter, PlainAdapter } from './logger.js';

describe('Logger', () => {
  it('records nested steps and restores depth after failure', async () => {
    const adapter = new MemoryAdapter();
    const logger = new Logger(adapter);

    await expect(
      logger.step('outer', () =>
        logger.step('inner', () => {
          throw new Error('failure');
        })
      )
    ).rejects.toThrow('failure');

    await logger.step('recovery', () => 42);

    expect(logger.getStats()).toEqual({ passed: 1, failed: 2, total: 3 });
    expect(adapter.events.filter((event) => event.type === 'step:start')).toEqual([
      { type: 'step:start', title: 'outer', depth: 0 },
      { type: 'step:start', title: 'inner', depth: 1 },
      { type: 'step:start', title: 'recovery', depth: 0 },
    ]);
  });

  it('counts unsuccessful results without changing the return value', async () => {
    const logger = new Logger(new MemoryAdapter());
    expect(await logger.step('command', () => 1, { isSuccess: (code) => code === 0 })).toBe(1);
    expect(logger.getStats()).toEqual({ passed: 0, failed: 1, total: 1 });
    logger.resetStats();
    expect(logger.getStats().total).toBe(0);
  });

  it('serializes semantic events as JSON lines', async () => {
    const lines: string[] = [];
    const logger = new Logger(new JsonAdapter((line) => lines.push(line)));
    await logger.step('build', () => undefined);
    expect(lines.map((line) => JSON.parse(line).type)).toEqual([
      'step:start',
      'step:complete',
    ]);
  });

  it('strips ANSI escape sequences in plain output', () => {
    const lines: string[] = [];
    const adapter = new PlainAdapter((line) => lines.push(line));
    adapter.write('\x1b[31merror\x1b[0m');
    expect(lines).toEqual(['error']);
  });
});
