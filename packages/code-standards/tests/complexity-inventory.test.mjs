import assert from "node:assert/strict";
import test from "node:test";
import { spawnSync } from "node:child_process";
import {
  mkdtempSync,
  writeFileSync,
  rmSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import {
  inspectFunctionIdentities,
  buildComplexityInventory,
  readComplexityDiagnostic,
} from "../tools/complexity-inventory.mjs";

import {
  compareComplexityInventories,
} from "../tools/complexity-ratchet.mjs";

import {
  resolveBinary,
} from "../tools/resolve-binary.mjs";

const filename = "probe.ts";

function identities(source) {
  return inspectFunctionIdentities(filename, source);
}

function nativeDiagnostics(source) {
  const root = mkdtempSync(
    join(tmpdir(), "rod-complexity-"),
  );

  try {
    writeFileSync(
      join(root, ".oxlintrc.json"),
      JSON.stringify({
        categories: { correctness: "off" },
        rules: {
          "eslint/complexity": ["error", 1],
        },
      }),
    );

    writeFileSync(join(root, filename), source);

    const result = spawnSync(
      resolveBinary("oxlint"),
      [
        "--config",
        join(root, ".oxlintrc.json"),
        "--format",
        "json",
        filename,
      ],
      {
        cwd: root,
        encoding: "utf8",
        maxBuffer: 8 * 1024 * 1024,
      },
    );

    if (result.error) throw result.error;

    assert.ok(
      [0, 1].includes(result.status),
      result.stderr,
    );

    return JSON.parse(result.stdout)
      .diagnostics
      .filter(
        (item) =>
          item.code === "eslint(complexity)",
      );
  } finally {
    rmSync(root, {
      recursive: true,
      force: true,
    });
  }
}

function collect(source) {
  return buildComplexityInventory(
    filename,
    source,
    nativeDiagnostics(source),
  );
}

test("named functions survive line movement", () => {
  const before = identities(
    "function handle() { return 1; }",
  );

  const after = identities(
    "\n\nfunction handle() { return 2; }",
  );

  assert.equal(
    before[0].identity,
    after[0].identity,
  );
});

test("renamed functions receive new identities", () => {
  const before = identities(
    "function first() {}",
  );

  const after = identities(
    "function second() {}",
  );

  assert.notEqual(
    before[0].identity,
    after[0].identity,
  );
});

test("arrow bindings are structurally named", () => {
  const result = identities(
    "const render = () => 1;",
  );

  assert.equal(result.length, 1);
  assert.equal(result[0].ambiguous, false);
});

test("anonymous callbacks fail closed", () => {
  const result = identities(
    "[1].map(value => value ? 1 : 0);",
  );

  assert.equal(result[0].ambiguous, true);
});

test("nested named functions retain lexical scope", () => {
  const result = identities(`
    function a() {
      function run() {}
    }
    function b() {
      function run() {}
    }
  `);

  assert.equal(result.length, 4);

  assert.equal(
    new Set(result.map((entry) => entry.identity)).size,
    4,
  );
});

test("class methods have distinct class scopes", () => {
  const result = identities(`
    class A { run() {} }
    class B { run() {} }
  `);

  assert.equal(result.length, 2);

  assert.notEqual(
    result[0].identity,
    result[1].identity,
  );
});

test("duplicate identities are ambiguous", () => {
  const result = identities(`
    if (true) {
      function run() {}
    }
    if (false) {
      function run() {}
    }
  `);

  assert.ok(
    result.every((entry) => entry.ambiguous),
  );
});

test("malformed diagnostics fail closed", () => {
  assert.throws(() =>
    readComplexityDiagnostic({
      code: "eslint(complexity)",
      message: "Unknown format",
    }),
  );
});

test("native Oxlint parity for named functions", () => {
  const result = collect(`
    export function handle(x: number) {
      if (x) return 1;
      return 0;
    }
  `);

  assert.equal(result.inventory.length, 1);
  assert.equal(result.inventory[0].complexity, 2);
  assert.equal(result.unresolved.length, 0);
});

test("native byte offsets handle Unicode", () => {
  const result = collect(`
    const prefix = "ação 🌻";

    export function handle(x: number) {
      if (x) return 1;
      return 0;
    }
  `);

  assert.equal(result.inventory.length, 1);
  assert.equal(result.inventory[0].complexity, 2);
  assert.equal(result.unresolved.length, 0);
});

test("native arrow diagnostics map to bindings", () => {
  const result = collect(`
    export const render = (x: number) =>
      x ? 1 : 0;
  `);

  assert.equal(result.inventory.length, 1);
  assert.equal(result.inventory[0].complexity, 2);
  assert.equal(result.unresolved.length, 0);
});

test("native class method diagnostics map correctly", () => {
  const result = collect(`
    export class Service {
      run(x: number) {
        return x || 1;
      }
    }
  `);

  assert.equal(result.inventory.length, 1);
  assert.equal(result.inventory[0].complexity, 2);
  assert.equal(result.unresolved.length, 0);
});

test("anonymous native diagnostics remain unresolved", () => {
  const result = collect(`
    export const values = [1].map(
      x => x ? 1 : 0,
    );
  `);

  assert.equal(result.inventory.length, 0);
  assert.equal(result.unresolved.length, 1);
});

test("native inventory feeds the ratchet", () => {
  const before = collect(`
    export function handle(x: number) {
      if (x > 0) return 1;
      if (x < 0) return 2;
      return 0;
    }
  `);

  const after = collect(`
    export function handle(x: number) {
      if (x > 0) return 1;
      return 0;
    }
  `);

  assert.equal(before.unresolved.length, 0);
  assert.equal(after.unresolved.length, 0);

  const result = compareComplexityInventories(
    before.inventory,
    after.inventory,
    { limit: 1 },
  );

  assert.equal(result.ok, true);
  assert.equal(result.summary.improved, 1);
});

test("native regression cannot be hidden", () => {
  const before = collect(`
    export function handle(x: number) {
      if (x > 0) return 1;
      return 0;
    }
  `);

  const after = collect(`
    export function handle(x: number) {
      if (x > 0) return 1;
      if (x < 0) return 2;
      return 0;
    }
  `);

  assert.equal(before.unresolved.length, 0);
  assert.equal(after.unresolved.length, 0);

  const result = compareComplexityInventories(
    before.inventory,
    after.inventory,
    { limit: 1 },
  );

  assert.equal(result.ok, false);
  assert.equal(result.summary.regressions, 1);
});
