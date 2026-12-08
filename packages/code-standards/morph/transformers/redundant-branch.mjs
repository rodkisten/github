/** Retain condition evaluation even when both branches return the same boolean. */
export function redundantBranch(node, source) {
  if (node.type !== "IfStatement" || !node.alternate) return;
  const unwrap = branch => branch.type === "BlockStatement" &&
    branch.body.length === 1 ? branch.body[0] : branch;
  const a = unwrap(node.consequent);
  const b = unwrap(node.alternate);
  if (a.type !== "ReturnStatement" || b.type !== "ReturnStatement") return;
  if (a.argument?.type !== "Literal" || b.argument?.type !== "Literal") return;
  const value = a.argument.value;
  if (typeof value !== "boolean" || value !== b.argument.value) return;
  return {
    rule: "remove-redundant-branch",
    start: node.start,
    end: node.end,
    text: "return ((" + source.slice(node.test.start, node.test.end) +
      "), " + String(value) + ");",
  };
}
