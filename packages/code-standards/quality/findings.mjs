import { createHash } from 'node:crypto';
import { relative, isAbsolute } from 'node:path';

const normalize = p => isAbsolute(p) ? relative(process.cwd(),p).replaceAll('\\','/') : p.replaceAll('\\','/').replace(/^\.\//,'');
const id = parts => createHash('sha256').update(JSON.stringify(parts)).digest('hex');
export function findings(report) {
  const result = [];
  for (const clone of report.duplicates?.duplicates ?? []) {
    const locations = [clone.firstFile,clone.secondFile].map(f => ({path:normalize(f.name),startLine:f.start,endLine:f.end})).sort((a,b)=>a.path.localeCompare(b.path)||a.startLine-b.startLine);
    result.push({id:id(['duplicate',locations.map(l=>l.path),clone.fragment ?? locations]),kind:'duplicate',severity:'error',locations});
  }
  for (const v of report.architecture?.summary?.violations ?? []) {
    const locations = [v.from,v.to].filter(Boolean).map(path=>({path:normalize(path)}));
    result.push({id:id(['architecture',v.rule?.name,locations]),kind:'architecture',rule:v.rule?.name,severity:v.rule?.severity,locations,...(v.line ? {line:v.line} : {}),...(v.replacement ? {replacement:v.replacement} : {})});
  }
  return result;
}
export function compareBaseline(current, baseline = []) {
  const counts = new Map();
  for (const f of baseline) counts.set(f.id,(counts.get(f.id)??0)+1);
  return current.filter(f=>{const count=counts.get(f.id)??0;if(!count)return true;counts.set(f.id,count-1);return false;});
}
