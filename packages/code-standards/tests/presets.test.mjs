import { test } from "node:test";
import assert from "node:assert/strict";
import { spawnSync } from "node:child_process";
import { mkdtempSync, writeFileSync, rmSync, readFileSync } from "node:fs";
import { join, resolve } from "node:path";
import { tmpdir } from "node:os";

const root = resolve(import.meta.dirname, "..");
function run(tool, args) {
  const result = spawnSync(join(root, "node_modules", ".bin", tool), args, {
    encoding: "utf8",
    cwd: root,
  });
  assert.ifError(result.error);
  return { status: result.status, output: result.stdout + result.stderr };
}
function fixture(name, content, callback) {
  const dir = mkdtempSync(join(tmpdir(), "rod-standards-"));
  try {
    const file = join(dir, name);
    writeFileSync(file, content);
    callback(file);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
for (const preset of ["base", "react", "node", "worker", "library"]) {
  test(preset + " accepts valid TypeScript", () => {
    fixture("valid.ts", "export const value: number = 1;\n", (file) => {
      const result = run("oxlint", [
        "-c",
        join(root, "oxlint", preset + ".json"),
        file,
      ]);
      assert.equal(result.status, 0, result.output);
    });
  });
}
test("base rejects explicit any", () => {
  fixture("invalid.ts", "export const value: any = 1;\n", (file) => {
    const result = run("oxlint", ["-c", join(root, "oxlint/base.json"), file]);
    assert.equal(result.status, 1, result.output);
    assert.match(result.output, /no-explicit-any/);
  });
});
test("base reports oversized files and functions", () => {
  const { rules } = JSON.parse(
    readFileSync(join(root, "oxlint/base.json"), "utf8"),
  );
  const fileLimit = rules["eslint/max-lines"][1].max;
  const functionLimit = rules["eslint/max-lines-per-function"][1].max;
  const cases = [
    [
      "max-lines",
      Array.from(
        { length: fileLimit + 1 },
        (_, i) => "export const v" + i + " = " + i + ";",
      ).join("\n"),
    ],
    [
      "max-lines-per-function",
      "export function huge() {\nlet n = 0;\n" +
        "n += 1;\n".repeat(functionLimit + 1) +
        "return n;\n}",
    ],
  ];
  for (const [rule, source] of cases) {
    fixture("oversized.ts", source, (file) => {
      const result = run("oxlint", [
        "-c",
        join(root, "oxlint/base.json"),
        file,
      ]);
      assert.equal(result.status, 0, result.output);
      assert.match(result.output, new RegExp(rule));
    });
  }
});
test("React 19 accepts ref as a prop and automatic JSX runtime", () => {
  fixture(
    "button.tsx",
    'import type { Ref } from "react";\nexport function Button({ ref }: { ref?: Ref<HTMLButtonElement> }) { return <button ref={ref} />; }\n',
    (file) => {
      const result = run("oxlint", [
        "-c",
        join(root, "oxlint/react.json"),
        file,
      ]);
      assert.equal(result.status, 0, result.output);
    },
  );
});
test("React rejects conditional hooks", () => {
  fixture(
    "counter.tsx",
    'import { useState } from "react";\nexport function Counter({ enabled }: { enabled: boolean }) { if (enabled) { useState(0); } return <div />; }\n',
    (file) => {
      const result = run("oxlint", [
        "-c",
        join(root, "oxlint/react.json"),
        file,
      ]);
      assert.equal(result.status, 1, result.output);
      assert.match(result.output, /rules-of-hooks/);
    },
  );
});
test("react rejects multiple components", () => {
  fixture(
    "components.tsx",
    "export function First() { return <div />; }\nexport function Second() { return <span />; }\n",
    (file) => {
      const result = run("oxlint", [
        "-c",
        join(root, "oxlint/react.json"),
        file,
      ]);
      assert.equal(result.status, 1, result.output);
      assert.match(result.output, /no-multi-comp/);
    },
  );
});
test("formatter accepts canonical output and rejects unformatted source", () => {
  fixture("format.ts", 'export const value = { name: "rod" }\n', (file) => {
    const config = ["-c", join(root, "oxfmt.json")];
    const before = run("oxfmt", [...config, "--check", file]);
    assert.equal(before.status, 1, before.output);
    const fix = run("oxfmt", [...config, file]);
    assert.equal(fix.status, 0, fix.output);
    const after = run("oxfmt", [...config, "--check", file]);
    assert.equal(after.status, 0, after.output);
  });
});

test("Balanced test fixtures are exempt from size metrics", () => {
  const source = [
    "export function calculate() {",
    "  let count = 0;",
    ...Array.from({ length: 300 }, () => "  count++;"),
    "  return count;",
    "}",
  ].join("\n");

  fixture("example.test.ts", source, (file) => {
    const result = run("oxlint", ["-c", join(root, "oxlint/base.json"), file]);

    assert.equal(result.status, 0, result.output);
    assert.doesNotMatch(result.output, /max-lines-per-function/);
  });
});
