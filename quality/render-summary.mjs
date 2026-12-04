const esc = v => String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const names={'duplicate':'Code duplication','no-relative-cross-workspace':'Workspace boundaries','no-private-workspace-import':'Private package imports','reuse-centralized-setup':'Centralized CI setup','no-circular':'Circular dependencies','no-unresolved':'Unresolved imports','no-undeclared':'Undeclared dependencies'};
const advice={'duplicate':'Extract shared behavior after comparing responsibilities.','no-relative-cross-workspace':'Import through the public workspace package.','no-private-workspace-import':'Use or explicitly expose a public export.','reuse-centralized-setup':'Reuse the shared action.','no-circular':'Separate responsibilities or invert the dependency.'};
export function renderSummary(report) {
 const groups=new Map();
 for(const f of report.findings){const key=f.rule??f.kind; if(!groups.has(key))groups.set(key,[]);groups.get(key).push(f);}
 const fresh=new Set(report.newFindings.map(f=>f.id));
 const lines=['# 🧬 Quality audit','',report.errors.length?'⚠️ **Incomplete scan**': '✓ **Scan completed**','', '| Duplications | Architecture | New findings | Scanner errors |','| ---: | ---: | ---: | ---: |','| '+report.findings.filter(f=>f.kind==='duplicate').length+' | '+report.findings.filter(f=>f.kind==='architecture').length+' | '+report.newFindings.length+' | '+report.errors.length+' |','','## Review by category',''];
 for(const [key,items] of [...groups].sort((a,b)=>b[1].length-a[1].length)){
  lines.push('<details>','<summary><strong>'+esc(names[key]??key)+'</strong> · '+items.length+' findings</summary>','','**Recommended action:** '+esc(advice[key]??'Review the dependency and its intended boundary.'),'');
  for(const f of items.slice(0,100)){
   lines.push('- '+(fresh.has(f.id)?'🆕 ':'')+f.locations.map(l=>'<code>'+esc(l.path)+(l.startLine?':'+l.startLine+'–'+l.endLine:f.line?':'+f.line:'')+'</code>').join(' → '));
   if(f.replacement)lines.push('  - '+esc(f.replacement));
  }
  if(items.length>100)lines.push('- Remaining findings in JSON artifact.');
  lines.push('','</details>','');
 }
 if(report.errors.length){lines.push('## Scanner errors','');for(const e of report.errors)lines.push('- '+esc(e.tool)+': '+esc(e.message));}
 lines.push('','Full machine-readable data: quality.json artifact.','');
 return lines.join('\n');
}
