import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync } from 'node:fs';
import { resolve, dirname, relative, sep } from 'node:path';

export function discoverWorkspaces(root=process.cwd()) {
  if (!existsSync(resolve(root,'pnpm-workspace.yaml'))) return [];
  const output=execFileSync('pnpm',['list','-r','--depth','-1','--json'],{cwd:root,encoding:'utf8',maxBuffer:16*1024*1024});
  return JSON.parse(output).filter(p=>p.path && resolve(p.path)!==resolve(root)).map(p=>{
    const manifest=JSON.parse(readFileSync(resolve(p.path,'package.json'),'utf8'));
    return {path:relative(root,p.path).split(sep).join('/'),name:manifest.name,exports:manifest.exports};
  }).sort((a,b)=>b.path.length-a.path.length);
}
export function workspaceViolations(modules,workspaces) {
  const owner=path=>workspaces.find(w=>path===w.path||path.startsWith(w.path+'/'));
  const result=[];
  for(const m of modules??[]) {
    const from=owner(m.source);
    if(!from)continue;
    for(const d of m.dependencies??[]) {
      if(typeof d.module!=='string'||!/^\.\.?\//.test(d.module))continue;
      const target=resolve(dirname(resolve(m.source)),d.module);
      const to=owner(relative(process.cwd(),target).split(sep).join('/'));
      if(to&&to.path!==from.path)result.push({from:m.source,to:d.resolved??d.module,rule:{name:'no-relative-cross-workspace',severity:'error'}});
    }
  }
  return result;
}
