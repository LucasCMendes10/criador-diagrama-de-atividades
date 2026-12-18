import { test } from 'node:test';
import assert from 'node:assert/strict';
import { edgeEndpoints, nodeSize } from '../src/ui/geometry.js';

const close = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} ≈ ${b}`);

test('nodeSize por tipo', () => {
  assert.deepEqual(nodeSize({ type: 'start' }), { w: 36, h: 36 });
  assert.deepEqual(nodeSize({ type: 'end' }), { w: 36, h: 36 });
  assert.deepEqual(nodeSize({ type: 'action' }), { w: 160, h: 56 });
  assert.deepEqual(nodeSize({ type: 'decision' }), { w: 140, h: 80 });
});

test('retângulos lado a lado: linha recortada nas bordas', () => {
  const a = { type: 'action', x: 0, y: 0 };
  const b = { type: 'action', x: 300, y: 0 };
  const p = edgeEndpoints(a, b);
  close(p.x1, 80); close(p.x2, 220); close(p.y1, 0); close(p.y2, 0);
});

test('círculos na vertical', () => {
  const p = edgeEndpoints({ type: 'start', x: 0, y: 0 }, { type: 'end', x: 0, y: 100 });
  close(p.y1, 18); close(p.y2, 82); close(p.x1, 0); close(p.x2, 0);
});

test('losango: recorte na ponta', () => {
  const p = edgeEndpoints({ type: 'decision', x: 0, y: 0 }, { type: 'action', x: 300, y: 0 });
  close(p.x1, 70);
  const down = edgeEndpoints({ type: 'decision', x: 0, y: 0 }, { type: 'action', x: 0, y: 300 });
  close(down.y1, 40);
});

test('losango na diagonal fica na borda (|x|/70 + |y|/40 = 1)', () => {
  const p = edgeEndpoints({ type: 'decision', x: 0, y: 0 }, { type: 'action', x: 300, y: 300 });
  close(Math.abs(p.x1) / 70 + Math.abs(p.y1) / 40, 1);
});

test('nós sobrepostos não quebram', () => {
  const p = edgeEndpoints({ type: 'action', x: 5, y: 5 }, { type: 'action', x: 5, y: 5 });
  for (const v of Object.values(p)) assert.ok(Number.isFinite(v));
});
