import { test } from 'node:test';
import assert from 'node:assert/strict';
import { workflowViolations } from './workflow-policy.mjs';
test('centralized setup policy detects raw setup actions but allows checkout and shared setup',()=>{
  const yaml=['steps:','  - uses: actions/checkout@v4','  - uses: pnpm/action-setup@v4','    with:','      version: 12','  - uses: "actions/setup-node@v4"','  - uses: rodkisten/github/setup-pnpm@main','  # uses: actions/setup-node@v4'].join('\n');
  assert.deepEqual(workflowViolations(yaml,'workflow.yml').map(v=>v.line),[3,6]);
});
