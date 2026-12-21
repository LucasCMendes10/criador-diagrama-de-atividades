import { test } from 'node:test';
import assert from 'node:assert/strict';
import { analyzeLoops } from '../src/engine/loops.js';
import { idadeDiagram, contadorDiagram, tabuadaDiagram } from './helpers.js';

const edgeId = (d, from, to) => d.edges.find((e) => e.from === from && e.to === to).id;

test('contador: uma linha de volta, chegando no losango', () => {
  const d = contadorDiagram();
  const { backEdges, loopBody } = analyzeLoops(d);
  assert.deepEqual([...backEdges], [[edgeId(d, 'show', 'd'), 'd']]);
  assert.deepEqual([...loopBody.get('d')].sort(), ['d', 'inc', 'show']);
});

test('fluxo sem laço não tem linhas de volta', () => {
  const { backEdges, loopBody } = analyzeLoops(idadeDiagram());
  assert.equal(backEdges.size, 0);
  assert.equal(loopBody.size, 0);
});

test('tabuada: laço de dentro contido no de fora', () => {
  const d = tabuadaDiagram(3, 2);
  const { backEdges, loopBody } = analyzeLoops(d);
  assert.equal(backEdges.get(edgeId(d, 'incJ', 'dj')), 'dj');
  assert.equal(backEdges.get(edgeId(d, 'incI', 'di')), 'di');
  assert.deepEqual([...loopBody.get('dj')].sort(), ['dj', 'incJ', 'show']);
  assert.ok(loopBody.get('di').has('dj'));
  assert.ok(!loopBody.get('di').has('fim'));
});
