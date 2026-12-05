import test from 'node:test';
import assert from 'node:assert/strict';
import { buildGraph, toMermaid } from '../architecture/graph-command.mjs';

test('graph deduplicates edges and preserves isolated modules', () => {
  const graph = buildGraph([
    { source: 'a.js', dependencies: [{ resolved: 'b.js' }, { resolved: 'b.js' }] },
    { source: 'c.js', dependencies: [] },
  ]);
  assert.deepEqual(graph.nodes, ['a.js', 'b.js', 'c.js']);
  assert.deepEqual(graph.edges, [{ from: 'a.js', to: 'b.js' }]);
  assert.match(toMermaid(graph), /n0 --> n1/);
});

test('graph rejects missing module data', () => {
  assert.throws(() => buildGraph(null));
});

test('Mermaid escapes quotes in filenames', () => {
  const graph = buildGraph([{ source: 'a"b.js', dependencies: [] }]);
  assert.ok(toMermaid(graph).includes('a#34;b.js'));
});
