import { test } from 'node:test';
import assert from 'node:assert/strict';
import { workspaceViolations, publicSubpath } from './workspaces.mjs';
test('relative imports cross arbitrary workspace boundaries but named imports do not',()=>{
  const modules=[{source:'services/api/src/index.ts',dependencies:[
    {module:'../../../libs/core/src/index',resolved:'libs/core/src/index.ts'},
    {module:'@scope/core',resolved:'libs/core/src/index.ts'},
    {module:'./local',resolved:'services/api/src/local.ts'}
  ]}];
  const violations=workspaceViolations(modules,[{path:'services/api'},{path:'libs/core',name:'@scope/core'}]);
  assert.equal(violations.length,1);
  assert.equal(violations[0].rule.name,'no-relative-cross-workspace');
});
test('public exports allow exact and wildcard paths but reject private paths',()=>{
  const exports={'.':'./index.js','./public/*':'./public/*.js','./public/private/*':null};
  assert.equal(publicSubpath(exports,'.'),true);
  assert.equal(publicSubpath(exports,'./public/foo'),true);
  assert.equal(publicSubpath(exports,'./public/private/foo'),false);
  assert.equal(publicSubpath(exports,'./src/foo'),false);
  assert.equal(publicSubpath({import:'./index.js'},'.'),true);
});
test('named deep imports must be exported',()=>{
  const modules=[{source:'api/index.ts',dependencies:[{module:'@scope/core/src/internal'},{module:'@scope/core/utils'},{module:'@scope/core'}]}];
  const workspaces=[{path:'api'},{path:'core',name:'@scope/core',exports:{'.':'./index.js','./utils':'./utils.js'}}];
  assert.deepEqual(workspaceViolations(modules,workspaces).map(v=>v.to),['@scope/core/src/internal']);
});
