import { parseSync } from 'oxc-parser';

const functionTypes = new Set([
  'FunctionDeclaration',
  'FunctionExpression',
  'ArrowFunctionExpression',
]);

function children(node) {
  return Object.values(node)
    .flatMap(value => Array.isArray(value) ? value : [value])
    .filter(value =>
      value &&
      typeof value === 'object' &&
      typeof value.type === 'string'
    );
}

function hasJsx(node) {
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

function nameOf(node, ancestors) {
  const parent = ancestors.at(-1);

  if (parent?.type === 'VariableDeclarator') {
    return parent.id?.name ?? '';
  }

  if (parent?.type === 'CallExpression') {
    const callee =
      parent.callee.name ??
      parent.callee.property?.name;

    if (['memo', 'forwardRef'].includes(callee)) {
      return nameOf(parent, ancestors.slice(0, -1));
    }
  }

  return node.id?.name ?? '';
}

export function inspectFunctionBudgets(filename, source) {
  const parsed = parseSync(filename, source);

  if (parsed.errors.length) {
    throw new Error(`Cannot inspect invalid source: ${filename}`);
  }

  const violations = [];

  function visit(node, ancestors) {
    if (functionTypes.has(node.type) && node.body) {
      const name = nameOf(node, ancestors);

      const component =
        /^[A-Z]/.test(name) && hasJsx(node.body);

      const hook = /^use[A-Z]/.test(name);
      const limit = component ? 150 : 60;

      const lines = source
        .slice(node.start, node.end)
        .split(/\r?\n/)
        .filter(line => line.trim())
        .length;

      if (lines > limit) {
        violations.push({
          name: name || '<anonymous>',
          kind: component
            ? 'component'
            : hook
              ? 'hook'
              : 'function',
          lines,
          limit,
          line: source
            .slice(0, node.start)
            .split('\n').length,
        });
      }
    }

    for (const child of children(node)) {
      visit(child, [...ancestors, node]);
    }
  }

  visit(parsed.program, []);

  return violations;
}
