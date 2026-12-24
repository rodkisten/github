import { test } from "node:test";
import assert from "node:assert/strict";

import { inspectFunctionBudgets } from "../architecture/function-budget.mjs";

const body = (n) => "let count = 0;\n" + "count++;\n".repeat(n);

test("ordinary functions retain 150 line budget", () => {
  const result = inspectFunctionBudgets(
    "example.tsx",
    `function calculate() {
      ${body(170)}
      return count;
    }`,
  );

  assert.equal(result.length, 1);
  assert.equal(result[0].limit, 150);
  assert.equal(result[0].kind, "function");
});

test("custom hooks retain 150 line budget", () => {
  const result = inspectFunctionBudgets(
    "example.tsx",
    `function useCounter() {
      ${body(170)}
      return count;
    }`,
  );

  assert.equal(result[0].limit, 150);
  assert.equal(result[0].kind, "hook");
});

test("React 19 accepts ref as prop", () => {
  const result = inspectFunctionBudgets(
    "example.tsx",
    `function Button({ ref }) {
      ${body(170)}
      return <button ref={ref}>{count}</button>;
    }`,
  );

  assert.deepEqual(result, []);
});

test("oversized React components are reported", () => {
  const result = inspectFunctionBudgets(
    "example.tsx",
    `const Button = () => {
      ${body(270)}
      return <button>{count}</button>;
    }`,
  );

  assert.equal(result[0].limit, 250);
  assert.equal(result[0].kind, "component");
});

test("memo and forwardRef preserve component budget", () => {
  for (const wrapper of ["memo", "React.forwardRef"]) {
    const result = inspectFunctionBudgets(
      "example.tsx",
      `const Button = ${wrapper}(() => {
        ${body(170)}
        return <button>{count}</button>;
      });`,
    );

    assert.deepEqual(result, []);
  }
});

test("PascalCase alone does not identify a component", () => {
  const result = inspectFunctionBudgets(
    "example.tsx",
    `function Utility() {
      ${body(170)}
      return count;
    }`,
  );

  assert.equal(result[0].limit, 150);
});

test("nested JSX callbacks do not classify outer utilities", () => {
  const result = inspectFunctionBudgets(
    "example.tsx",
    `function Utility() {
      ${body(170)}
      return items.map(item => <div>{item}</div>);
    }`,
  );

  assert.equal(result[0].limit, 150);
});
