import { parseSync } from "oxc-parser";
import { transformers } from "./transformers/index.mjs";
export { booleanReturn } from "./transformers/boolean-return.mjs";

/** Visit ESTree nodes without relying on parent pointers. */
export function* walk(node, parent) {
  if (!node || typeof node !== "object") return;
  if (typeof node.type === "string") yield { node, parent };
  for (const value of Object.values(node)) {
    if (Array.isArray(value)) {
      for (const child of value) yield* walk(child, node);
    } else if (value && typeof value === "object") {
      yield* walk(value, node);
    }
  }
}

function parse(filename, source) {
  const result = parseSync(filename, source);
  if (result.errors.length) throw new Error("Morph refuses invalid syntax");
  return result;
}

/** Plan non-overlapping edits; never discard comments. */
export function planMorph(filename, source) {
  const { program, comments } = parse(filename, source);
  const candidates = [];
  for (const { node, parent } of walk(program)) {
    const edit = transformers.map(rule => rule(node, source, parent)).find(Boolean);
    if (!edit) continue;
    if (comments.some(c => c.start < edit.end && c.end > edit.start)) continue;
    candidates.push(edit);
  }
  const selected = [];
  for (const edit of candidates.sort((a, b) => a.start - b.start || b.end - a.end)) {
    if (selected.at(-1)?.end > edit.start) continue;
    selected.push(edit);
  }
  return selected;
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
