import {
  buildComplexityInventory,
  readComplexityDiagnostic,
} from "./complexity-inventory.mjs";

import {
  compareComplexityInventories,
  DEFAULT_COMPLEXITY_LIMIT,
} from "./complexity-ratchet.mjs";

function groupDiagnostics(diagnostics, limit) {
  if (!Array.isArray(diagnostics)) {
    throw new Error("Invalid native diagnostics");
  }

  const groups = new Map();

  for (const diagnostic of diagnostics) {
    const native = readComplexityDiagnostic(diagnostic);

    if (native === null) continue;

    if (
      native.limit !== limit ||
      diagnostic.severity !== "error"
    ) {
      throw new Error(
        "Complexity policy mismatch",
      );
    }

    const filename = diagnostic.filename;

    if (
      typeof filename !== "string" ||
      !filename
    ) {
      throw new Error("Missing diagnostic filename");
    }

    if (!groups.has(filename)) {
      groups.set(filename, []);
    }

    groups.get(filename).push(diagnostic);
  }

  return groups;
}

function collect(groups, readSource) {
  const inventory = [];
  const unresolved = [];

  for (const [filename, diagnostics] of groups) {
    const source = readSource(filename);

    if (typeof source !== "string") {
      throw new Error(
        `Missing source for diagnostic: ${filename}`,
      );
    }

    const result = buildComplexityInventory(
      filename,
      source,
      diagnostics,
    );

    inventory.push(...result.inventory);

    unresolved.push(...result.unresolved);
  }

  return { inventory, unresolved };
}

function validateSnapshot(snapshot) {
  if (
    !snapshot ||
    typeof snapshot.oxlintVersion !== "string" ||
    !snapshot.oxlintVersion ||
    typeof snapshot.policyDigest !== "string" ||
    !/^[a-f0-9]{64}$/.test(snapshot.policyDigest) ||
    typeof snapshot.readSource !== "function"
  ) {
    throw new Error("Invalid complexity snapshot");
  }
}

export function compareComplexityReports(
  before,
  after,
  { limit = DEFAULT_COMPLEXITY_LIMIT } = {},
) {
  validateSnapshot(before);
  validateSnapshot(after);

  if (
    before.oxlintVersion !== after.oxlintVersion
  ) {
    throw new Error(
      "Cannot compare different Oxlint versions",
    );
  }

  if (
    before.policyDigest !== after.policyDigest
  ) {
    throw new Error(
      "Cannot compare different complexity policies",
    );
  }

  const previous = collect(
    groupDiagnostics(before.diagnostics, limit),
    before.readSource,
  );

  const current = collect(
    groupDiagnostics(after.diagnostics, limit),
    after.readSource,
  );

  const comparison = compareComplexityInventories(
    previous.inventory,
    current.inventory,
    { limit },
  );

  return {
    ...comparison,
    ok:
      comparison.ok &&
      current.unresolved.length === 0,
    unresolved: {
      before: previous.unresolved,
      after: current.unresolved,
    },
    oxlintVersion: after.oxlintVersion,
    policyDigest: after.policyDigest,
  };
}
