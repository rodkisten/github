import { styleText } from 'node:util';

export function formatDiagnostic(item, color = false) {
  const paint = (style, value) =>
    color ? styleText(style, value) : value;

  const location = [
    item.file,
    item.line,
    item.column ?? 1,
  ].join(':');

  const message = item.message ??
    `${item.kind} ${item.name} exceeds its line budget`;

  const output = [
    `${paint('red', 'error')}[${item.rule}]: ${message}`,
    `  ${paint('cyan', '╭─')} ${location}`,
  ];

  if (item.snippet !== undefined) {
    const number = String(item.line);
    const gutter = ' '.repeat(number.length);
    const offset = Math.max(0, (item.column ?? 1) - 1);

    const prefix = item.snippet
      .slice(0, offset)
      .replace(/[^\t]/g, ' ');

    output.push(
      `  ${gutter} │`,
      `  ${number} │ ${item.snippet}`,
      `  ${gutter} │ ${prefix}${paint('red', '^')}`,
    );
  }

  if (item.lines !== undefined) {
    output.push(
      `  ${paint('yellow', 'note')}: ${item.lines} lines; maximum ${item.limit}`,
    );
  }

  if (item.suggestion) {
    output.push(
      `  ${paint('green', 'help')}: ${item.suggestion}`,
    );
  }

  output.push('  ╰─');

  return output.join('\n');
}
