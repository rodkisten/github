import test from 'node:test';
import assert from 'node:assert/strict';
import { toSvg, toHtml } from '../architecture/graph-render.mjs';

const graph = { nodes: ['<script>alert(1)</script>', 'b.js'], edges: [
  { from: '<script>alert(1)</script>', to: 'b.js' },
] };

test('SVG escapes untrusted filenames', () => {
  const svg = toSvg(graph);
  assert.ok(svg.startsWith('<svg'));
  assert.ok(svg.includes('&lt;script&gt;'));
  assert.ok(!svg.includes('<script>'));
  assert.ok(svg.includes('marker-end'));
});

test('HTML is standalone and escapes filenames', () => {
  const html = toHtml(graph);
  assert.ok(html.startsWith('<!doctype html>'));
  assert.ok(html.includes('2 modules'));
  assert.ok(!html.includes('<script>'));
  assert.ok(html.includes('<svg'));
});

test('empty graph has valid dimensions', () => {
  assert.ok(toSvg({ nodes: [], edges: [] }).includes('height="100"'));
});
