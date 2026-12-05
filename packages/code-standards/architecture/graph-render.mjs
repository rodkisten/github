const escape = value => String(value).replace(/[&<>"']/g, char =>
  ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);

export function toSvg(graph) {
  const width = 960;
  const row = 48;
  const height = Math.max(100, graph.nodes.length * row + 40);
  const positions = new Map(graph.nodes.map((name, index) => [name, 40 + index * row]));
  const edges = graph.edges.map(({ from, to }, index) => {
    const a = positions.get(from);
    const b = positions.get(to);
    const x = 560 + (index % 18) * 20;
    const path = a === b
      ? `M520 ${a - 6} H${x} V${a + 6} H520`
      : `M520 ${a} H${x} V${b} H520`;
    return `<path d="${path}" fill="none" stroke="#64748b" opacity=".65" marker-end="url(#arrow)"><title>${escape(from)} → ${escape(to)}</title></path>`;
  });
  const nodes = graph.nodes.map(name => {
    const y = positions.get(name);
    const short = name.length > 65 ? '…' + name.slice(-64) : name;
    return `<g><title>${escape(name)}</title><rect x="20" y="${y - 16}" width="500" height="32" rx="6" fill="#1e293b" stroke="#475569"/><text x="32" y="${y + 5}" fill="#f8fafc" font-size="12" font-family="monospace">${escape(short)}</text></g>`;
  });
  return [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" role="img" aria-label="Dependency graph">`,
    '<defs><marker id="arrow" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto"><path d="M0 0 L8 4 L0 8 Z" fill="#64748b"/></marker></defs>',
    '<rect width="100%" height="100%" fill="#0f172a"/>',
    ...edges, ...nodes, '</svg>',
  ].join('\n');
}

export function toHtml(graph) {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>Rod Code Standards | Dependency graph</title>
<style>
body{font:14px system-ui;background:#0f172a;color:#f8fafc;margin:24px}
h1{font-size:22px}section{overflow:auto;border:1px solid #475569;border-radius:8px}
summary{cursor:pointer;padding:12px}li{overflow-wrap:anywhere;margin:6px}
</style></head><body>
<h1>Dependency graph</h1>
<p>${graph.nodes.length} modules · ${graph.edges.length} dependencies</p>
<section>${toSvg(graph)}</section>
<details><summary>Dependency list</summary><ul>
${graph.edges.map(edge => '<li>' + escape(edge.from) + ' → ' + escape(edge.to) + '</li>').join('\n')}
</ul></details></body></html>`;
}
