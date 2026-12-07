import test from "node:test"
import assert from "node:assert/strict"
import { runFix } from "../tools/fix.mjs"

test("safe fix preserves lint failure and formats", () => {
  const previous = process.exitCode
  try {
    runFix(["--type-aware"], args => {
      assert.deepEqual(args, ["--fix", "--type-aware"])
      process.exitCode = 1
    }, (tool, args) => {
      assert.equal(tool, "oxfmt")
      assert.deepEqual(args, ["."])
      process.exitCode = 0
    }, () => 0)
    assert.equal(process.exitCode, 1)
  } finally {
    process.exitCode = previous
  }
})

test("check never requests writes", () => {
  const previous = process.exitCode
  try {
    runFix(["--check"], args => {
      assert.deepEqual(args, [])
      process.exitCode = 0
    }, (tool, args) => {
      assert.deepEqual(args, ["--check", "."])
      process.exitCode = 0
    }, () => 0)
  } finally {
    process.exitCode = previous
  }
})

test("dangerous fixes are rejected", () => {
  assert.throws(() => runFix(["--fix-dangerously"]), /Usage/)
})
