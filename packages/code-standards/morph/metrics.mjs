import { parseSync } from "oxc-parser";

const functions = new Set(["FunctionDeclaration", "FunctionExpression", "ArrowFunctionExpression"]);
const decisions = new Set(["IfStatement", "ConditionalExpression", "ForStatement", "ForInStatement", "ForOfStatement", "WhileStatement", "DoWhileStatement", "CatchClause"]);

export function measure(filename, source) {
  const parsed = parseSync(filename, source);
  if (parsed.errors.length) throw new Error("Invalid syntax");
  const results = [];
  function visit(node, current, depth = 0) {
    if (!node || typeof node !== "object") return;
    if (functions.has(node.type)) {
      current = { name: node.id?.name ?? "<anonymous>", start: node.start, complexity: 1, nesting: 0 };
      results.push(current);
      depth = 0;
    }
    if (current && decisions.has(node.type)) {
      current.complexity++;
      depth++;
      current.nesting = Math.max(current.nesting, depth);
    }
    if (current && (node.type === "LogicalExpression" ||
        (node.type === "SwitchCase" && node.test))) current.complexity++;
    for (const value of Object.values(node)) {
      if (Array.isArray(value)) {
        for (const child of value) visit(child, current, depth);
      } else if (value && typeof value === "object") visit(value, current, depth);
    }
  }
  visit(parsed.program);
  return results;
}
