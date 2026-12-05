import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';

const replacements = new Map([
  ['actions/setup-node','rodkisten/github/setup-node or setup-pnpm'],
  ['pnpm/action-setup','rodkisten/github/setup-pnpm']
]);
export function workflowViolations(source,path) {
  const result=[];
  for(const [i,line] of source.split(/\r?\n/).entries()) {
    const match=line.match(/^\s*(?:-\s*)?uses:\s*['"]?([^\s@'"#]+)@/);
    const action=match?.[1];
    if(!replacements.has(action))continue;
    result.push({from:path,to:action, line:i+1,replacement:replacements.get(action),rule:{name:'reuse-centralized-setup',severity:'error'}});
  }
  return result;
}
export function scanWorkflows(root=process.cwd()) {
  const dir=join(root,'.github','workflows');
  if(!existsSync(dir))return [];
  return readdirSync(dir,{withFileTypes:true}).filter(e=>e.isFile()&&/\.ya?ml$/.test(e.name)).flatMap(e=>workflowViolations(readFileSync(join(dir,e.name),'utf8'),'.github/workflows/'+e.name));
}
