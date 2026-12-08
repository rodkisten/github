import { parseSync } from "oxc-parser";

/** Visit ESTree nodes without relying on parent pointers. */
export function* walk(node) {
  if (!node || typeof node !== "object") return;
  if (typeof node.type === "string") yield node;
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) {
      for (const child of value) yield* walk(child);
    } else if (value && typeof value === "object") {
      yield* walk(value);
    }
  }
}

function parse(filename, source) {
  const result = parseSync(filename, source);
  if (result.errors.length) throw new Error("Morph refuses invalid syntax");
  return result;
}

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

/** Plan non-overlapping edits; never discard comments. */
export function planMorph(filename, source) {
  const { program, comments } = parse(filename, source);
  const candidates = [];
  for (const node of walk(program)) {
    const edit = booleanReturn(node, source);
    if (!edit) continue;
    if (comments.some(c => c.start < edit.end && c.end > edit.start)) continue;
    candidates.push(edit);
  }
  return candidates.sort((a, b) => a.start - b.start);
}

export function applyMorph(filename, source) {
  const edits = planMorph(filename, source);
  let output = source;
  for (const edit of [...edits].reverse()) {
    output = output.slice(0, edit.start) + edit.text + output.slice(edit.end);
  }
  parse(filename, output);
  return { output, edits };
}
