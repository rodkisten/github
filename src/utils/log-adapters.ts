import type { LogAdapter, LogEvent } from './logger.js';

type Sink = (line: string) => void;

const stdout: Sink = (line) => {
  process.stdout.write(`${line}\n`);
};

export class JsonAdapter implements LogAdapter {
  constructor(private readonly sink: Sink = stdout) {}

  event(event: LogEvent): void {
    this.sink(JSON.stringify(event));
  }

  write(_line: string): void {}
  group(_title: string): void {}
  endGroup(): void {}
}

export class PlainAdapter implements LogAdapter {
  constructor(private readonly sink: Sink = stdout) {}

  write(line: string): void {
    this.sink(line.replace(/\x1b\[[0-9;]*m/g, ''));
  }

  group(_title: string): void {}
  endGroup(): void {}
}

export class MemoryAdapter implements LogAdapter {
  readonly lines: string[] = [];
  readonly events: LogEvent[] = [];
  readonly groups: string[] = [];

  write(line: string): void {
    this.lines.push(line);
  }

  event(event: LogEvent): void {
    this.events.push(event);
  }

  group(title: string): void {
    this.groups.push(title);
  }

  endGroup(): void {}

  clear(): void {
    this.lines.length = 0;
    this.events.length = 0;
    this.groups.length = 0;
  }
}
