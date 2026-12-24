import assert from "node:assert/strict";
import test from "node:test";

import {
  compareComplexityInventories,
  evaluateComplexity,
} from "../tools/complexity-ratchet.mjs";

function fn(identity, complexity) {
  return { identity, complexity };
}

test("unchanged existing debt is accepted", () => {
  const result = evaluateComplexity({
    previous: 263,
    current: 263,
  });

  assert.equal(result.ok, true);
  assert.equal(result.ceiling, 263);
  assert.equal(result.debt, 243);
});

test("improving existing debt is accepted", () => {
  const result = evaluateComplexity({
    previous: 263,
    current: 180,
  });

  assert.equal(result.ok, true);
  assert.equal(result.delta, -83);
});

test("worsening existing debt is blocked", () => {
  assert.equal(
    evaluateComplexity({
      previous: 180,
      current: 190,
    }).ok,
    false,
  );
});

test("growth within the standard budget is accepted", () => {
  assert.equal(
    evaluateComplexity({
      previous: 10,
      current: 20,
    }).ok,
    true,
  );
});

test("crossing the standard budget is blocked", () => {
  assert.equal(
    evaluateComplexity({
      previous: 19,
      current: 21,
    }).ok,
    false,
  );
});

test("new functions must respect the standard budget", () => {
  assert.equal(
    evaluateComplexity({
      previous: null,
      current: 20,
    }).ok,
    true,
  );

  assert.equal(
    evaluateComplexity({
      previous: null,
      current: 21,
    }).ok,
    false,
  );
});

test("improvement cannot compensate another regression", () => {
  const result = compareComplexityInventories(
    [fn("a", 100), fn("b", 25)],
    [fn("a", 30), fn("b", 26)],
  );

  assert.equal(result.ok, false);
  assert.equal(result.summary.improved, 1);
  assert.equal(result.summary.regressions, 1);
  assert.equal(result.regressions[0].identity, "b");

  assert.ok(
    result.summary.debtAfter < result.summary.debtBefore,
  );
});

test("removed functions cannot donate complexity", () => {
  const result = compareComplexityInventories(
    [fn("old", 200)],
    [fn("new", 25)],
  );

  assert.equal(result.ok, false);
  assert.deepEqual(result.removed, ["old"]);
  assert.equal(result.regressions[0].previous, null);
});

test("renamed identity is treated conservatively", () => {
  const result = compareComplexityInventories(
    [fn("file::oldName", 50)],
    [fn("file::newName", 50)],
  );

  assert.equal(result.ok, false);
});

test("duplicate structural identities fail closed", () => {
  assert.throws(
    () =>
      compareComplexityInventories(
        [fn("same", 50), fn("same", 70)],
        [],
      ),
    /Ambiguous function identity/,
  );

  assert.throws(
    () =>
      compareComplexityInventories(
        [],
        [fn("same", 10), fn("same", 12)],
      ),
    /Ambiguous function identity/,
  );
});

test("malformed inventories are rejected", () => {
  for (const inventory of [
    null,
    {},
    [null],
    [fn("", 20)],
    [fn("a", -1)],
    [fn("a", NaN)],
    [fn("a", 1.5)],
  ]) {
    assert.throws(
      () => compareComplexityInventories(inventory, []),
    );
  }
});

test("invalid limits are rejected", () => {
  for (const limit of [0, -1, NaN, 1.5, "20"]) {
    assert.throws(
      () =>
        compareComplexityInventories([], [], { limit }),
    );
  }
});

test("report order is deterministic", () => {
  const before = [fn("b", 30), fn("a", 40)];
  const after = [fn("a", 35), fn("b", 29)];

  assert.deepEqual(
    compareComplexityInventories(before, after),
    compareComplexityInventories(
      [...before].reverse(),
      [...after].reverse(),
    ),
  );
});

test("debt accounting is exact", () => {
  const result = compareComplexityInventories(
    [fn("a", 40), fn("b", 30), fn("c", 10)],
    [fn("a", 30), fn("c", 15)],
  );

  assert.equal(result.ok, true);
  assert.equal(result.summary.debtBefore, 30);
  assert.equal(result.summary.debtAfter, 10);
  assert.equal(result.summary.removed, 1);
});

test("empty inventories are valid", () => {
  const result = compareComplexityInventories([], []);

  assert.equal(result.ok, true);
  assert.equal(result.summary.regressions, 0);
});

test("lower debt becomes the next comparison ceiling", () => {
  const first = compareComplexityInventories(
    [fn("a", 100)],
    [fn("a", 50)],
  );

  const second = compareComplexityInventories(
    [fn("a", 50)],
    [fn("a", 51)],
  );

  assert.equal(first.ok, true);
  assert.equal(second.ok, false);
});
