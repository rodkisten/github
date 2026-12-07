import { parseSync } from "oxc-parser";

function kind(node) {
  if (node.type === "VariableDeclaration") return node.kind;
  if (node.type === "ImportDeclaration") return "import";
  if (/^(If|For|While|DoWhile|Switch|Try|Return|Throw)/.test(node.type)) return "control";
  return null;
}

export function spaceStatements(filename, source) {
  const parsed = parseSync(filename, source);
  if (parsed.errors.length) throw new Error("Cannot format invalid source");
  // Avoid offset ambiguity for non-ASCII input until parser offsets are verified.
  if (/[^\x00-\x7f]/.test(source)) return source;
  const edits = [];
  const newline = source.includes("\r\n") ? "\r\n" : "\n";
  function visit(node) {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) {
      for (const child of node) visit(child);
      return;
    }
    if (["Program", "BlockStatement", "StaticBlock"].includes(node.type)) {
      const body = node.body;
      for (let i = 1; i < body.length; i++) {
        const a = body[i - 1], b = body[i];
        const left = kind(a), right = kind(b);
        const gap = source.slice(a.end, b.start);
        if (!/^[ \t]*(?:\r?\n[ \t]*)+$/.test(gap)) continue;
        if (!left && !right) continue;
        const indent = gap.slice(gap.lastIndexOf("\n") + 1);
        const count = left === right && left !== "control" ? 1 : 2;
        const replacement = newline.repeat(count) + indent;
        if (gap !== replacement) edits.push([a.end, b.start, replacement]);
      }
    }
    for (const child of Object.values(node)) visit(child);
  }
  visit(parsed.program);
  let output = source;
  for (const [start, end, replacement] of edits.sort((a, b) => b[0] - a[0])) {
    output = output.slice(0, start) + replacement + output.slice(end);
  }
  if (parseSync(filename, output).errors.length) throw new Error("Spacing produced invalid source");
  return output;
}
