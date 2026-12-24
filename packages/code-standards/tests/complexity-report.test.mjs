import assert from "node:assert/strict";
import test from "node:test";

import {
  compareComplexityReports,
} from "../tools/complexity-report.mjs";

import {
  inspectFunctionIdentities,
} from "../tools/complexity-inventory.mjs";

const filename = "example.ts";

const source = `
export function handle(x: number) {
  return x;
}
`;

function snapshot(
  complexity,
  {
    text = source,
    version = "1.96.0",
    policy = "a".repeat(64),
    limit = 20,
  } = {},
) {
  const [entry] = inspectFunctionIdentities(
    filename,
    text,
  );

  const diagnostics =
    complexity > limit
      ? [{
          filename,
          code: "eslint(complexity)",
          severity: "error",
          message:
            `function has a complexity of ${complexity}. ` +
            `Maximum allowed is ${limit}.`,
          labels: [{
            span: {
              offset: Buffer.byteLength(
                text.slice(0, entry.start),
              ),
              length: Buffer.byteLength(
                text.slice(entry.start, entry.end),
              ),
            },
          }],
        }]
      : [];

  return {
    diagnostics,
    oxlintVersion: version,
    policyDigest: policy,
    readSource: () => text,
  };
}

test("stable existing debt is accepted", () => {
  assert.equal(
    compareComplexityReports(
      snapshot(263),
      snapshot(263),
    ).ok,
    true,
  );
});

test("improved debt is accepted", () => {
  assert.equal(
    compareComplexityReports(
      snapshot(263),
      snapshot(180),
    ).ok,
    true,
  );
});

test("worsened debt is rejected", () => {
  assert.equal(
    compareComplexityReports(
      snapshot(180),
      snapshot(181),
    ).ok,
    false,
  );
});

test("new debt is rejected", () => {
  assert.equal(
    compareComplexityReports(
      snapshot(20),
      snapshot(21),
    ).ok,
    false,
  );
});

test("resolved debt is accepted", () => {
  assert.equal(
    compareComplexityReports(
      snapshot(30),
      snapshot(20),
    ).ok,
    true,
  );
});

test("renamed debt cannot inherit an allowance", () => {
  assert.equal(
    compareComplexityReports(
      snapshot(30),
      snapshot(30, {
        text: source.replace(
          "handle",
          "renamed",
        ),
      }),
    ).ok,
    false,
  );
});

test("different Oxlint versions are rejected", () => {
  assert.throws(
    () =>
      compareComplexityReports(
        snapshot(30),
        snapshot(30, {
          version: "different",
        }),
      ),
    /different Oxlint versions/,
  );
});

test("different policy digests are rejected", () => {
  assert.throws(
    () =>
      compareComplexityReports(
        snapshot(30),
        snapshot(30, {
          policy: "b".repeat(64),
        }),
      ),
    /different complexity policies/,
  );
});

test("different native limits are rejected", () => {
  assert.throws(
    () =>
      compareComplexityReports(
        snapshot(30),
        snapshot(30, { limit: 10 }),
      ),
    /policy mismatch/,
  );
});

test("missing source fails closed", () => {
  const after = snapshot(30);

  after.readSource = () => null;

  assert.throws(
    () =>
      compareComplexityReports(
        snapshot(30),
        after,
      ),
    /Missing source/,
  );
});

test("anonymous debt remains unresolved", () => {
  const text = "[1].map(x => x ? 1 : 0);";

  const result = compareComplexityReports(
    snapshot(30, { text }),
    snapshot(30, { text }),
  );

  assert.equal(result.ok, false);
  assert.equal(result.unresolved.after.length, 1);
});

test("non-complexity diagnostics are not consumed", () => {
  const before = snapshot(20);
  const after = snapshot(20);

  after.diagnostics.push({
    filename,
    code: "typescript(no-explicit-any)",
    severity: "error",
  });

  const result = compareComplexityReports(
    before,
    after,
  );

  assert.equal(result.ok, true);
  assert.equal(after.diagnostics.length, 1);
});
