import {test} from 'node:test';
import assert from 'node:assert/strict';
import {renderSummary} from './render-summary.mjs';
test('groups findings and escapes paths',()=>{
 const f={id:'1',kind:'duplicate',locations:[{path:'<script>',startLine:1,endLine:9}]};
 const result=renderSummary({findings:[f],newFindings:[f],errors:[]});
 assert.match(result,/<details>/);
 assert.match(result,/&lt;script&gt;/);
 assert.doesNotMatch(result,/<script>/);
 assert.match(result,/Code duplication/);
});
