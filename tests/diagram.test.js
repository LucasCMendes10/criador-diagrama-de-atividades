import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  createDiagram, addNode, updateNode, removeNode, removeEdge, getNode, outgoing, incoming,
  newEdgeLabel, connect, connectionMessage, addScenario, updateScenario, removeScenario,
  serialize, deserialize,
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

test('createDiagram: versão 1, vazio, configurações padrão', () => {
  const d = createDiagram();
  assert.equal(d.version, 1);
  assert.equal(typeof d.id, 'string');
  assert.deepEqual(d.nodes, []);
  assert.deepEqual(d.edges, []);
  assert.deepEqual(d.scenarios, []);
  assert.deepEqual(d.settings, { showArrows: false, useForm: true, stepLimit: 500 });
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

test('serialize/deserialize ida e volta', () => {
  const { d, start, action } = setup();
  connect(d, start.id, action.id);
  addScenario(d, { name: 'x', inputs: {}, expectedOutputs: ['a'] });
  assert.deepEqual(deserialize(serialize(d)), d);
});

test('deserialize recusa versão ou conteúdo inválido', () => {
  assert.throws(() => deserialize('{"version":2}'));
  assert.throws(() => deserialize('lixo'));
  assert.throws(() => deserialize('{"version":1}'));
});

test('deserialize normaliza dados vindos de fora (plugin)', () => {
  const d = deserialize(JSON.stringify({
    version: 1,
    nodes: [{ id: 'n1', type: 'action', x: 0, y: 0, verb: 'exibir', text: 5 }, { id: 'n2', type: 'end', name: null }],
    edges: [],
    scenarios: [{ id: 's1', name: 'x', inputs: { idade: 17 } }],
    settings: { stepLimit: 'abc' },
  }));
  assert.equal(d.nodes[0].text, '5');
  assert.equal(d.nodes[1].name, '');
  assert.deepEqual(d.scenarios[0].inputs, { idade: '17' });
  assert.deepEqual(d.scenarios[0].expectedOutputs, []);
  assert.ok(!('expectedEnd' in d.scenarios[0]));
  assert.equal(d.scenarios[0].hideExpected, false);
  assert.equal(d.settings.stepLimit, 500);
});
