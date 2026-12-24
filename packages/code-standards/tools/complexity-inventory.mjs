import { parseSync } from "oxc-parser";

import {
  children,
  functionTypes,
} from "../architecture/source-context.mjs";

const COMPLEXITY_RULE = "eslint(complexity)";

function staticName(node) {
  if (!node) return null;

  if (
    node.type === "Identifier" ||
    node.type === "PrivateIdentifier"
  ) {
    return node.name;
  }

  if (
    node.type === "Literal" &&
    ["string", "number"].includes(typeof node.value)
  ) {
    return String(node.value);
  }

  return null;
}

function propertyName(node) {
  if (node.computed && node.key?.type !== "Literal") {
    return null;
  }

  return staticName(node.key);
}

function bindingName(node, ancestors) {
  const parent = ancestors.at(-1);

  if (
    parent?.type === "VariableDeclarator" &&
    parent.init === node
  ) {
    return staticName(parent.id);
  }

  if (
    [
      "Property",
      "MethodDefinition",
      "PropertyDefinition",
    ].includes(parent?.type) &&
    parent.value === node
  ) {
    const name = propertyName(parent);

    if (name === null) return null;

    return JSON.stringify([
      parent.type,
      parent.kind ?? "value",
      parent.static ?? false,
      name,
    ]);
  }

  return staticName(node.id);
}

function scopeSegment(node) {
  if (
    node.type === "ClassDeclaration" ||
    node.type === "ClassExpression"
  ) {
    const name = staticName(node.id);

    return name === null
      ? null
      : ["class", name];
  }

  if (
    node.type === "VariableDeclarator" &&
    node.init?.type === "ObjectExpression"
  ) {
    const name = staticName(node.id);

    return name === null
      ? null
      : ["object", name];
  }

  return undefined;
}

function functionIdentity(node, ancestors, scope) {
  const name = bindingName(node, ancestors);

  if (name === null || scope.includes(null)) {
    return null;
  }

  return [
    ...scope,
    ["function", node.type, name],
  ];
}

function walk(node, ancestors, scope, output) {
  let nextScope = scope;

  const segment = scopeSegment(node);

  if (segment !== undefined) {
    nextScope = [...scope, segment];
  }

  if (functionTypes.has(node.type) && node.body) {
    const identity = functionIdentity(
      node,
      ancestors,
      nextScope,
    );

    output.push({
      identity,
      start: node.start,
      end: node.end,
    });

    nextScope = identity ?? [...nextScope, null];
  }

  for (const child of children(node)) {
    walk(
      child,
      [...ancestors, node],
      nextScope,
      output,
    );
  }
}

function validateFilename(filename) {
  if (
    typeof filename !== "string" ||
    !filename ||
    filename.startsWith("/") ||
    filename.includes("\\") ||
    filename.split("/").includes("..")
  ) {
    throw new Error("Invalid inventory filename");
  }
}

export function inspectFunctionIdentities(
  filename,
  source,
) {
  validateFilename(filename);

  const parsed = parseSync(filename, source);

  if (parsed.errors.length) {
    throw new Error(`Cannot parse ${filename}`);
  }

  const output = [];

  walk(parsed.program, [], [], output);

  const counts = new Map();

  for (const entry of output) {
    if (entry.identity === null) continue;

    const key = JSON.stringify([
      filename,
      ...entry.identity,
    ]);

    entry.identity = key;

    counts.set(key, (counts.get(key) ?? 0) + 1);
  }

  return output.map((entry) => ({
    ...entry,
    ambiguous:
      entry.identity === null ||
      counts.get(entry.identity) !== 1,
  }));
}

function utf16Offset(source, byteOffset) {
  const bytes = Buffer.from(source);

  if (
    !Number.isSafeInteger(byteOffset) ||
    byteOffset < 0 ||
    byteOffset > bytes.length
  ) {
    throw new Error("Invalid native diagnostic offset");
  }

  const prefix = bytes.subarray(0, byteOffset);
  const decoded = prefix.toString("utf8");

  if (!Buffer.from(decoded).equals(prefix)) {
    throw new Error("Offset splits a UTF-8 character");
  }

  return decoded.length;
}

export function readComplexityDiagnostic(diagnostic) {
  if (diagnostic.code !== COMPLEXITY_RULE) {
    return null;
  }

  const match = diagnostic.message?.match(
    / has a complexity of (\d+)\. Maximum allowed is (\d+)\.$/,
  );

  if (!match || diagnostic.labels?.length !== 1) {
    throw new Error("Unsupported complexity diagnostic");
  }

  const complexity = Number(match[1]);
  const limit = Number(match[2]);
  const span = diagnostic.labels[0].span;

  if (
    !Number.isSafeInteger(complexity) ||
    !Number.isSafeInteger(limit) ||
    complexity <= limit ||
    limit < 0 ||
    !span ||
    !Number.isSafeInteger(span.offset) ||
    !Number.isSafeInteger(span.length) ||
    span.length < 1
  ) {
    throw new Error("Invalid complexity diagnostic");
  }

  return { complexity, limit, span };
}

function findFunction(functions, start, end) {
  const exact = functions.filter(
    (entry) =>
      entry.start === start && entry.end === end,
  );

  if (exact.length === 1) return exact[0];

  return null;
}

export function buildComplexityInventory(
  filename,
  source,
  diagnostics,
) {
  const functions = inspectFunctionIdentities(
    filename,
    source,
  );

  const inventory = [];
  const unresolved = [];
  const seen = new Set();

  for (const diagnostic of diagnostics) {
    const native = readComplexityDiagnostic(diagnostic);

    if (native === null) continue;

    if (diagnostic.filename !== filename) {
      throw new Error("Diagnostic filename mismatch");
    }

    const start = utf16Offset(
      source,
      native.span.offset,
    );

    const end = utf16Offset(
      source,
      native.span.offset + native.span.length,
    );

    const entry = findFunction(functions, start, end);

    if (
      !entry ||
      entry.ambiguous ||
      seen.has(entry.identity)
    ) {
      unresolved.push(diagnostic);
      continue;
    }

    seen.add(entry.identity);

    inventory.push({
      identity: entry.identity,
      complexity: native.complexity,
    });
  }

  return { inventory, unresolved };
}
