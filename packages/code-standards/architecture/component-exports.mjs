import { parseSync } from 'oxc-parser';

const functionTypes = new Set([
  'FunctionDeclaration',
  'FunctionExpression',
  'ArrowFunctionExpression',
]);

function containsJsx(node) {
  if (!node || typeof node !== 'object') return false;

  if (
    node.type === 'JSXElement' ||
    node.type === 'JSXFragment'
  ) {
    return true;
  }

  return Object.values(node).some(value => {
    const children = Array.isArray(value) ? value : [value];

    return children.some(child =>
      child &&
      typeof child === 'object' &&
      !functionTypes.has(child.type) &&
      containsJsx(child)
    );
  });
}

function unwrap(node) {
  if (!node) return null;

  if (functionTypes.has(node.type)) return node;

  if (node.type === 'CallExpression') {
    const name =
      node.callee.name ??
      node.callee.property?.name;

    if (['memo', 'forwardRef'].includes(name)) {
      return unwrap(node.arguments[0]);
    }
  }

  if (
    [
      'TSAsExpression',
      'TSSatisfiesExpression',
      'TSNonNullExpression',
      'ParenthesizedExpression',
    ].includes(node.type)
  ) {
    return unwrap(node.expression);
  }

  return null;
}

function collectDeclaration(node, declarations) {
  if (!node) return;

  if (node.type === 'FunctionDeclaration' && node.id) {
    declarations.set(node.id.name, node);
  }

  if (node.type === 'VariableDeclaration') {
    for (const item of node.declarations) {
      if (item.id.type === 'Identifier') {
        declarations.set(item.id.name, item.init);
      }
    }
  }
}

function declarationNames(node) {
  const declarations = new Map();
  collectDeclaration(node, declarations);
  return [...declarations.keys()];
}

export function inspectComponentExports(filename, source) {
  const parsed = parseSync(filename, source);

  if (parsed.errors.length) {
    throw new Error(`Cannot inspect invalid source: ${filename}`);
  }

  const declarations = new Map();
  const exported = new Map();

  for (const node of parsed.program.body) {
    collectDeclaration(node.declaration ?? node, declarations);
  }

  function register(name, node) {
    const fn = unwrap(node);

    if (!fn || !containsJsx(fn.body)) return;
    if (name !== 'default' && !/^[A-Z]/.test(name)) return;

    exported.set(fn.start, { name, node: fn });
  }

  for (const node of parsed.program.body) {
    if (node.type === 'ExportNamedDeclaration') {
      if (node.exportKind === 'type' || node.source) continue;

      for (const name of declarationNames(node.declaration)) {
        register(name, declarations.get(name));
      }

      for (const specifier of node.specifiers ?? []) {
        if (specifier.exportKind === 'type') continue;

        const name = specifier.local?.name;

        if (name) register(name, declarations.get(name));
      }
    }

    if (node.type === 'ExportDefaultDeclaration') {
      const declaration = node.declaration;

      if (declaration.type === 'Identifier') {
        register(
          declaration.name,
          declarations.get(declaration.name),
        );
      } else {
        register(
          declaration.id?.name ?? 'default',
          declaration,
        );
      }
    }
  }

  const components = [...exported.values()]
    .sort((a, b) => a.node.start - b.node.start);

  return components.slice(1).map(({ name, node }) => ({
    rule: 'architecture/component-exports',
    severity: 'error',
    kind: 'component-export',
    name,
    line: source.slice(0, node.start).split('\n').length,
    limit: 1,
    count: components.length,
    message: `Extract ${name} into its own component file`,
  }));
}
