import { test } from 'node:test';
import assert from 'node:assert/strict';
import { findings, compareBaseline } from './findings.mjs';
test('duplicate identity survives line shifts and reversed file order',()=>{
  const clone={firstFile:{name:'a.ts',start:1,end:9},secondFile:{name:'b.ts',start:3,end:11},fragment:'same code'};
  const a=findings({duplicates:{duplicates:[clone]}});
  const b=findings({duplicates:{duplicates:[{...clone,firstFile:{...clone.secondFile,start:20},secondFile:clone.firstFile}]}});
  assert.equal(a[0].id,b[0].id);
  assert.deepEqual(compareBaseline(b,a),[]);
  assert.equal(compareBaseline([...b,...b],a).length,1);
});
test('architecture findings preserve severity and rule',()=>{
  const [f]=findings({architecture:{summary:{violations:[{from:'a.ts',to:'b.ts',rule:{name:'no-circular',severity:'error'}}]}}});
  assert.equal(f.rule,'no-circular');
  assert.equal(f.severity,'error');
});
