function returnedBoolean(node) {
  if (node?.type === "BlockStatement" && node.body.length === 1) {
    node = node.body[0];
  }
  if (node?.type !== "ReturnStatement") return undefined;
  const value = node.argument;
  return value?.type === "Literal" && typeof value.value === "boolean"
    ? value.value : undefined;
}

/** Preserve evaluation order and ToBoolean without a shadowable global. */
export function booleanReturn(node, source) {
  if (node.type !== "IfStatement" || !node.alternate) return;
  const yes = returnedBoolean(node.consequent);
  const no = returnedBoolean(node.alternate);
  if (yes === undefined || no === undefined || yes === no) return;
  return {
    rule: "simplify-boolean-return",
    start: node.start,
    end: node.end,
    text: "return " + (yes ? "!!" : "!") +
      "(" + source.slice(node.test.start, node.test.end) + ");",
  };
}

