import { parseArgs } from 'node:util';
import { scanQuality } from './full-scan.mjs';
import { toSvg, toHtml } from './graph-render.mjs';

export function buildGraph(modules) {
  if (!Array.isArray(modules)) throw new Error('Missing dependency graph');
  const nodes = new Set();
  const edges = new Map();
  for (const module of modules) {
    if (typeof module.source !== 'string' || !Array.isArray(module.dependencies)) {
      throw new Error('Invalid dependency module');
    }
    nodes.add(module.source);
    for (const dependency of module.dependencies) {
      const target = dependency.resolved ?? dependency.module;
      if (typeof target !== 'string') throw new Error('Invalid dependency target');
      nodes.add(target);
      const edge = { from: module.source, to: target };
      edges.set(JSON.stringify([edge.from, edge.to]), edge);
    }
  }
  return {
    schemaVersion: 1,
    nodes: [...nodes].sort(),
    edges: [...edges.values()].sort((a, b) =>
      a.from.localeCompare(b.from) || a.to.localeCompare(b.to)),
  };
}

export function toMermaid(graph) {
  const ids = new Map(graph.nodes.map((node, index) => [node, 'n' + index]));
  const label = value => value.replace(/[&"<>`#\r\n]/g,
    character => '#' + character.charCodeAt(0) + ';');
  return [
    'flowchart LR',
    ...graph.nodes.map(node => '  ' + ids.get(node) + '["' + label(node) + '"]'),
    ...graph.edges.map(edge => '  ' + ids.get(edge.from) + ' --> ' + ids.get(edge.to)),
  ].join('\n');
}

export async function runGraph(command, args) {
  const { values, positionals } = parseArgs({
    args, allowPositionals: true,
    options: {
      format: { type: 'string', default: 'json' },
      'report-only': { type: 'boolean' },
      help: { type: 'boolean', short: 'h' },
    },
  });
  if (values.help) {
    console.log('rod-standards ' + command + ' [paths...] [--format json|mermaid|svg|html] [--report-only]');
    return;
  }
  if (!['json', 'mermaid', 'svg', 'html'].includes(values.format) ||
      (command === 'cycles' && values.format !== 'json')) {
    throw new Error('Unsupported output format');
  }
  const result = await scanQuality(positionals.length ? positionals : ['.'],
    { mode: 'architecture', includeGraph: command === 'graph' });
  if (result.errors.length) throw new Error(result.errors.map(error => error.message).join('\n'));
  if (command === 'cycles') {
    const violations = result.violations.filter(item => item.rule === 'dependency/no-circular');
    console.log(JSON.stringify({ schemaVersion: 1, violations }, null, 2));
    process.exitCode = violations.length && !values['report-only'] ? 1 : 0;
    return;
  }
  const graph = buildGraph(result.modules);
  const renderers = { mermaid: toMermaid, svg: toSvg, html: toHtml };
  console.log(values.format === 'json'
    ? JSON.stringify(graph, null, 2)
    : renderers[values.format](graph));
}
