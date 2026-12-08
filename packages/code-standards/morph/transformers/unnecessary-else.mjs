/** Keep the alternate block intact to preserve its lexical scope. */
export function unnecessaryElse(node, source, parent) {
  if (node.type !== "IfStatement" || !node.alternate ||
      !["BlockStatement", "Program", "SwitchCase"].includes(parent?.type)) return;
  const branch = node.consequent;
  if (branch.type !== "BlockStatement") return;
  const last = branch.body.at(-1);
  if (!["ReturnStatement", "ThrowStatement"].includes(last?.type)) return;
  if (node.alternate.type !== "BlockStatement") return;
  return {
    rule: "remove-unnecessary-else",
    start: branch.end,
    end: node.alternate.start,
    text: "\n",
  };
}
