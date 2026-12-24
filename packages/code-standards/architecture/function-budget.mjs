import {
  createSourceContext,
  functionTypes,
  children,
  hasJsx,
} from "./source-context.mjs";

function nameOf(node, ancestors) {
  const parent = ancestors.at(-1);

  if (parent?.type === "VariableDeclarator") {
    return parent.id?.name ?? "";
  }

  if (parent?.type === "CallExpression") {
    const callee = parent.callee.name ?? parent.callee.property?.name;

    if (["memo", "forwardRef"].includes(callee)) {
      return nameOf(parent, ancestors.slice(0, -1));
    }
  }

  return node.id?.name ?? "";
}

export function inspectFunctionBudgets(
  filename,
  source,
  context = createSourceContext(filename, source),
) {
  const normalizedFilename = filename.replaceAll("\\", "/");
  const isTest =
    /\.(?:test|spec)\.[^/]+$/.test(normalizedFilename) ||
    /(?:^|\/)(?:__tests__|fixtures|__snapshots__)(?:\/|$)/.test(
      normalizedFilename,
    );
  if (isTest) return [];
  const violations = [];

  function visit(node, ancestors) {
    if (functionTypes.has(node.type) && node.body) {
      const name = nameOf(node, ancestors);

      const component = /^[A-Z]/.test(name) && hasJsx(node.body);

      const hook = /^use[A-Z]/.test(name);
      const limit = component ? 250 : 150;

      const lines = context.countLines(node.start, node.end);

      if (lines > limit) {
        violations.push({
          name: name || "<anonymous>",
          kind: component ? "component" : hook ? "hook" : "function",
          lines,
          limit,
          ...context.location(node.start),
          suggestion: component
            ? "Extract rendering and interaction logic into smaller modules"
            : "Extract independent responsibilities into smaller functions",
        });
      }
    }

    for (const child of children(node)) {
      visit(child, [...ancestors, node]);
    }
  }

  visit(context.program, []);

  return violations;
}
