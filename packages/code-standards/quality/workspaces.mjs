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
export function publicSubpath(exports, subpath) {
  if (exports == null) return null;
  if (typeof exports === 'string' || Array.isArray(exports)) return subpath === '.';
  if (typeof exports !== 'object') return false;
  const keys=Object.keys(exports);
  if (!keys.some(k=>k.startsWith('.'))) return subpath === '.';
  if (Object.hasOwn(exports,subpath)) return exports[subpath] !== null;
  const matches=keys.filter(k=>k.includes('*')).filter(k=>{
    const [prefix,suffix]=k.split('*');
    return subpath.startsWith(prefix)&&subpath.endsWith(suffix)&&subpath.length>=prefix.length+suffix.length;
  }).sort((a,b)=>b.indexOf('*')-a.indexOf('*')||b.length-a.length);
  return matches.length>0 && exports[matches[0]]!==null;
}
export function workspaceViolations(modules,workspaces) {
  const owner=path=>workspaces.find(w=>path===w.path||path.startsWith(w.path+'/'));
  const result=[];
  for(const m of modules??[]) {
    const from=owner(m.source);
    if(!from)continue;
    for(const d of m.dependencies??[]) {
      if(typeof d.module!=='string')continue;
      if(!/^\.\.?\//.test(d.module)) {
        const target=workspaces.find(w=>w.name&&(d.module===w.name||d.module.startsWith(w.name+'/')));
        if(target&&target.path!==from.path) {
          const subpath=d.module===target.name?'.':'.'+d.module.slice(target.name.length);
          const allowed=publicSubpath(target.exports,subpath);
          if(allowed===false||(allowed===null&&subpath!=='.'))result.push({from:m.source,to:d.module,rule:{name:'no-private-workspace-import',severity:'error'}});
        }
        continue;
      }
      const target=resolve(dirname(resolve(m.source)),d.module);
      const to=owner(relative(process.cwd(),target).split(sep).join('/'));
      if(to&&to.path!==from.path)result.push({from:m.source,to:d.resolved??d.module,rule:{name:'no-relative-cross-workspace',severity:'error'}});
    }
  }
  return result;
}
