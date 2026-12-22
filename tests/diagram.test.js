import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createDiagram, addNode, updateNode, removeNode, removeEdge, getNode, outgoing, incoming,
  newEdgeLabel, connect, connectionMessage, addScenario, updateScenario, removeScenario,
  removeNodes, copyNodes, pasteClip, clipBounds,
} from '../src/model/diagram.js';

function setup() {
  const d = createDiagram();
  const start = addNode(d, 'start', { x: 0, y: 0 });
  const action = addNode(d, 'action', { x: 0, y: 100, verb: 'receber', text: 'idade' });
  const decision = addNode(d, 'decision', { x: 0, y: 200, condition: 'idade < 18' });
  const end = addNode(d, 'end', { x: 0, y: 300, name: 'Fim' });
  const other = addNode(d, 'action', { x: 200, y: 200, verb: 'exibir', text: '"oi"' });
  return { d, start, action, decision, end, other };
}

test('createDiagram: conteúdo de aba vazio', () => {
  assert.deepEqual(createDiagram(), { nodes: [], edges: [], scenarios: [] });
});

test('addNode gera ids únicos e guarda props', () => {
  const { d, start, action } = setup();
  assert.notEqual(start.id, action.id);
  assert.equal(getNode(d, action.id).text, 'idade');
  d.nodes.push({ id: 'n9', type: 'end', x: 0, y: 0 });
  const next = addNode(d, 'action');
  assert.ok(!['n1', 'n2', 'n3', 'n4', 'n5', 'n9'].includes(next.id));
});

test('updateNode aplica patch', () => {
  const { d, action } = setup();
  updateNode(d, action.id, { text: 'nome' });
  assert.equal(getNode(d, action.id).text, 'nome');
});

test('connect: start → ação', () => {
  const { d, start, action } = setup();
  const r = connect(d, start.id, action.id);
  assert.equal(r.ok, true);
  assert.deepEqual(outgoing(d, start.id).map((e) => e.to), [action.id]);
  assert.deepEqual(incoming(d, action.id).map((e) => e.from), [start.id]);
});

test('connect: ação → start é invertido', () => {
  const { d, start, action } = setup();
  const r = connect(d, action.id, start.id);
  assert.equal(r.ok, true);
  assert.equal(r.edge.from, start.id);
  assert.equal(r.edge.to, action.id);
});

test('connect: end → ação é invertido', () => {
  const { d, end, other } = setup();
  const r = connect(d, end.id, other.id);
  assert.equal(r.ok, true);
  assert.equal(r.edge.from, other.id);
  assert.equal(r.edge.to, end.id);
});

test('connect: bloqueios básicos', () => {
  const { d, start, action, end } = setup();
  assert.deepEqual(connect(d, action.id, action.id), { ok: false, reason: 'SELF' });
  assert.deepEqual(connect(d, start.id, end.id), { ok: false, reason: 'BOTH_CIRCLES' });
  const end2 = addNode(d, 'end');
  assert.deepEqual(connect(d, end.id, end2.id), { ok: false, reason: 'BOTH_CIRCLES' });
});

test('connect: ação só tem uma saída; duplicata é bloqueada', () => {
  const { d, action, decision, other } = setup();
  assert.equal(connect(d, action.id, decision.id).ok, true);
  assert.deepEqual(connect(d, action.id, decision.id), { ok: false, reason: 'DUPLICATE' });
  assert.deepEqual(connect(d, action.id, other.id), { ok: false, reason: 'ACTION_HAS_EXIT' });
});

test('connect: inversão que daria segunda saída à entrada é bloqueada', () => {
  const { d, start, action, other } = setup();
  connect(d, start.id, action.id);
  assert.deepEqual(connect(d, other.id, start.id), { ok: false, reason: 'ACTION_HAS_EXIT' });
});

test('connect: ação com saída ainda pode receber linha da entrada (invertida)', () => {
  const { d, start, action, decision } = setup();
  connect(d, action.id, decision.id);
  const r = connect(d, action.id, start.id);
  assert.equal(r.ok, true);
  assert.equal(r.edge.from, start.id);
});

test('connect: losango pede rótulo e completa o segundo', () => {
  const { d, decision, other, end } = setup();
  assert.equal(newEdgeLabel(d, decision.id), 'ask');
  assert.deepEqual(connect(d, decision.id, other.id), { ok: false, reason: 'LABEL_REQUIRED' });
  const first = connect(d, decision.id, other.id, 'true');
  assert.equal(first.ok, true);
  assert.equal(first.edge.label, 'true');
  assert.equal(newEdgeLabel(d, decision.id), 'false');
  const second = connect(d, decision.id, end.id);
  assert.equal(second.ok, true);
  assert.equal(second.edge.label, 'false');
  assert.equal(newEdgeLabel(d, decision.id), null);
  const extra = addNode(d, 'action');
  assert.deepEqual(connect(d, decision.id, extra.id), { ok: false, reason: 'DECISION_FULL' });
});

test('connect: rótulo já usado', () => {
  const { d, decision, other, end } = setup();
  connect(d, decision.id, other.id, 'true');
  assert.deepEqual(connect(d, decision.id, end.id, 'true'), { ok: false, reason: 'LABEL_TAKEN' });
});

test('newEdgeLabel: null para quem não é losango', () => {
  const { d, action } = setup();
  assert.equal(newEdgeLabel(d, action.id), null);
});

test('connectionMessage tem frase para cada motivo', () => {
  for (const reason of ['SELF', 'BOTH_CIRCLES', 'DUPLICATE', 'ACTION_HAS_EXIT', 'DECISION_FULL',
    'LABEL_REQUIRED', 'LABEL_TAKEN', 'INTO_START', 'FROM_END']) {
    assert.equal(typeof connectionMessage(reason), 'string');
    assert.ok(connectionMessage(reason).length > 0);
  }
  assert.match(connectionMessage('DECISION_FULL'), /duas saídas/);
});

test('removeNode remove arestas ligadas', () => {
  const { d, start, action, decision } = setup();
  connect(d, start.id, action.id);
  connect(d, action.id, decision.id);
  removeNode(d, action.id);
  assert.equal(getNode(d, action.id), undefined);
  assert.deepEqual(d.edges, []);
});

test('removeEdge', () => {
  const { d, start, action } = setup();
  const { edge } = connect(d, start.id, action.id);
  removeEdge(d, edge.id);
  assert.deepEqual(d.edges, []);
});

test('cenários: adicionar, atualizar, remover', () => {
  const { d } = setup();
  const s = addScenario(d, { name: 'Menor', inputs: { idade: '15' }, expectedOutputs: ['menor'] });
  assert.ok(!('expectedEnd' in s));
  assert.equal(s.hideExpected, false);
  updateScenario(d, s.id, { name: 'Menor de idade' });
  assert.equal(d.scenarios[0].name, 'Menor de idade');
  removeScenario(d, s.id);
  assert.deepEqual(d.scenarios, []);
});

function fluxo() {
  const d = createDiagram();
  const s = addNode(d, 'start', { x: 0, y: 0 });
  const a = addNode(d, 'action', { x: 0, y: 100, verb: 'exibir', text: '1' });
  const c = addNode(d, 'decision', { x: 0, y: 200, condition: 'x > 1' });
  const e = addNode(d, 'end', { x: 0, y: 300 });
  connect(d, s.id, a.id);
  connect(d, a.id, c.id);
  connect(d, c.id, e.id, 'true');
  d.edges[1].fromSide = 'bottom';
  d.edges[1].mid = 50;
  return { d, s, a, c, e };
}

test('removeNodes tira nós e linhas ligadas', () => {
  const { d, a, c } = fluxo();
  removeNodes(d, [a.id, c.id]);
  assert.equal(d.nodes.length, 2);
  assert.equal(d.edges.length, 0);
});

test('copyNodes leva só linhas internas', () => {
  const { d, a, c } = fluxo();
  const clip = copyNodes(d, [a.id, c.id]);
  assert.deepEqual(clip.nodes.map((n) => n.id), [a.id, c.id]);
  assert.equal(clip.edges.length, 1);
  clip.nodes[0].x = 999;
  assert.equal(a.x, 0);
});

test('pasteClip cria ids novos e desloca', () => {
  const { d, a, c } = fluxo();
  const clip = copyNodes(d, [a.id, c.id]);
  const { nodeIds, skippedEnd } = pasteClip(d, clip, { dx: 24, dy: 24 });
  assert.equal(skippedEnd, false);
  assert.equal(nodeIds.length, 2);
  assert.equal(new Set(d.nodes.map((n) => n.id)).size, 6);
  const pasted = nodeIds.map((id) => getNode(d, id));
  assert.deepEqual(pasted.map((n) => [n.x, n.y]), [[24, 124], [24, 224]]);
  const edge = d.edges.find((e) => e.from === nodeIds[0]);
  assert.equal(edge.to, nodeIds[1]);
});

test('pasteClip mantém label e lados e remove mid', () => {
  const { d, a, c, e } = fluxo();
  const { nodeIds } = pasteClip(d, copyNodes(d, [a.id, c.id]), { dx: 0, dy: 0 });
  const inner = d.edges.find((x) => x.from === nodeIds[0]);
  assert.equal(inner.fromSide, 'bottom');
  assert.equal('mid' in inner, false);
  const d2 = createDiagram();
  const { nodeIds: ids2 } = pasteClip(d2, copyNodes(d, [c.id, e.id]), { dx: 0, dy: 0 });
  assert.equal(d2.edges[0].label, 'true');
  assert.equal(ids2.length, 2);
});

test('pasteClip não cola segunda saída nem as linhas dela', () => {
  const { d, c, e } = fluxo();
  const { nodeIds, skippedEnd } = pasteClip(d, copyNodes(d, [c.id, e.id]), { dx: 24, dy: 0 });
  assert.equal(skippedEnd, true);
  assert.equal(nodeIds.length, 1);
  assert.equal(d.nodes.filter((n) => n.type === 'end').length, 1);
  assert.equal(d.edges.filter((x) => x.from === nodeIds[0]).length, 0);
});

test('pasteClip cola entrada repetida', () => {
  const { d, s } = fluxo();
  pasteClip(d, copyNodes(d, [s.id]), { dx: 24, dy: 0 });
  assert.equal(d.nodes.filter((n) => n.type === 'start').length, 2);
});

test('clipBounds dá o canto superior esquerdo do grupo', () => {
  const { d, a, c } = fluxo();
  assert.deepEqual(clipBounds(copyNodes(d, [a.id, c.id])), { minX: -96, minY: 68 });
});
