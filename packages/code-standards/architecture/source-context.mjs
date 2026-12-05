import { parseSync } from 'oxc-parser';

export const functionTypes = new Set([
  'FunctionDeclaration',
  'FunctionExpression',
  'ArrowFunctionExpression',
]);

export function children(node) {
  if (!node || typeof node !== 'object') return [];

  return Object.values(node)
    .flatMap(value => Array.isArray(value) ? value : [value])
    .filter(value =>
      value &&
      typeof value === 'object' &&
      typeof value.type === 'string'
    );
}

export function hasJsx(node) {
  if (!node) return false;

  if (
    node.type === 'JSXElement' ||
    node.type === 'JSXFragment'
  ) {
    return true;
  }

  return children(node).some(child =>
    !functionTypes.has(child.type) && hasJsx(child)
  );
}

function maskComments(source, comments) {
  let result = source;

  for (const comment of [...comments].sort(
    (a, b) => b.start - a.start,
  )) {
    const masked = source
      .slice(comment.start, comment.end)
      .replace(/[^\r\n]/g, ' ');

    result =
      result.slice(0, comment.start) +
      masked +
      result.slice(comment.end);
  }

  return result;
}

export function createSourceContext(filename, source) {
  const parsed = parseSync(filename, source);

  if (parsed.errors.length) {
    throw new Error(`Cannot inspect invalid source: ${filename}`);
  }

  const masked = maskComments(
    source,
    parsed.comments ?? [],
  );

  const sourceLines = source.split(/\r?\n/);

  return {
    filename,
    source,
    program: parsed.program,

    countLines(start, end) {
      return masked
        .slice(start, end)
        .split(/\r?\n/)
        .filter(line => line.trim())
        .length;
    },

    location(offset) {
      const before = source.slice(0, offset);
      const line = before.split('\n').length;
      const column = offset - before.lastIndexOf('\n');

      return {
        line,
        column,
        snippet: sourceLines[line - 1] ?? '',
      };
    },
  };
}
