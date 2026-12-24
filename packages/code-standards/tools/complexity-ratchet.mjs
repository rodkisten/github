export const DEFAULT_COMPLEXITY_LIMIT = 20;

function validateComplexity(value) {
  if (!Number.isSafeInteger(value) || value < 1) {
    throw new TypeError("Invalid cyclomatic complexity");
  }
}

function validateLimit(value) {
  if (!Number.isSafeInteger(value) || value < 1) {
    throw new TypeError("Invalid complexity limit");
  }
}

function validateIdentity(value) {
  if (
    typeof value !== "string" ||
    value.length === 0 ||
    value.trim() !== value
  ) {
    throw new TypeError("Invalid structural function identity");
  }
}

function indexInventory(inventory) {
  if (!Array.isArray(inventory)) {
    throw new TypeError("Expected a function inventory");
  }

  const index = new Map();

  for (const entry of inventory) {
    if (!entry || typeof entry !== "object") {
      throw new TypeError("Invalid function entry");
    }

    validateIdentity(entry.identity);
    validateComplexity(entry.complexity);

    if (index.has(entry.identity)) {
      throw new Error(
        `Ambiguous function identity: ${entry.identity}`,
      );
    }

    index.set(entry.identity, entry);
  }

  return index;
}

export function evaluateComplexity({
  previous,
  current,
  limit = DEFAULT_COMPLEXITY_LIMIT,
}) {
  validateLimit(limit);
  validateComplexity(current);

  if (previous !== null) {
    validateComplexity(previous);
  }

  const ceiling = Math.max(limit, previous ?? limit);

  return {
    previous,
    current,
    limit,
    ceiling,
    delta: previous === null ? null : current - previous,
    ok: current <= ceiling,
    debt: Math.max(0, current - limit),
  };
}

function classify(result) {
  if (!result.ok) {
    return "regression";
  }

  if (result.previous === null) {
    return "new";
  }

  if (result.current < result.previous) {
    return "improved";
  }

  if (result.current > result.previous) {
    return "within-budget";
  }

  return "unchanged";
}

function compareEntry(entry, previous, limit) {
  const evaluation = evaluateComplexity({
    previous: previous?.complexity ?? null,
    current: entry.complexity,
    limit,
  });

  return {
    identity: entry.identity,
    ...evaluation,
    status: classify(evaluation),
  };
}

function totalDebt(index, limit) {
  let total = 0;

  for (const entry of index.values()) {
    total += Math.max(0, entry.complexity - limit);
  }

  return total;
}

export function compareComplexityInventories(
  before,
  after,
  { limit = DEFAULT_COMPLEXITY_LIMIT } = {},
) {
  validateLimit(limit);

  const previous = indexInventory(before);
  const current = indexInventory(after);

  const entries = [...current.values()]
    .map((entry) =>
      compareEntry(
        entry,
        previous.get(entry.identity),
        limit,
      ),
    )
    .sort((left, right) =>
      left.identity.localeCompare(right.identity),
    );

  const removed = [...previous.keys()]
    .filter((identity) => !current.has(identity))
    .sort();

  const regressions = entries.filter(
    (entry) => !entry.ok,
  );

  return {
    schemaVersion: 1,
    limit,
    ok: regressions.length === 0,
    summary: {
      before: previous.size,
      after: current.size,
      regressions: regressions.length,
      improved: entries.filter(
        (entry) => entry.status === "improved",
      ).length,
      removed: removed.length,
      new: entries.filter(
        (entry) => entry.status === "new",
      ).length,
      debtBefore: totalDebt(previous, limit),
      debtAfter: totalDebt(current, limit),
    },
    entries,
    regressions,
    removed,
  };
}
