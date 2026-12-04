import { test } from 'node:test';
import assert from 'node:assert/strict';
import { workspaceViolations } from './workspaces.mjs';
test('relative imports cross arbitrary workspace boundaries but named imports do not',()=>{
  const modules=[{source:'services/api/src/index.ts',dependencies:[
    {module:'../../../libs/core/src/index',resolved:'libs/core/src/index.ts'},
    {module:'@scope/core',resolved:'libs/core/src/index.ts'},
    {module:'./local',resolved:'services/api/src/local.ts'}
  ]}];
  const violations=workspaceViolations(modules,[{path:'services/api'},{path:'libs/core'}]);
  assert.equal(violations.length,1);
  assert.equal(violations[0].rule.name,'no-relative-cross-workspace');
});
