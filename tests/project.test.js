import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  PROJECT_VERSION, createProject, createTab, getActiveTab, setActiveTab, addTab, renameTab,
  duplicateTab, removeTab, mergeTabs, subsetProject, serializeProject, deserializeProject,
} from '../src/model/project.js';

const names = (p) => p.tabs.map((t) => t.name);
const NOT_PROJECT = 'Este arquivo não é um projeto desta ferramenta';

test('createProject: versão 2, uma aba vazia, setas ligadas', () => {
  const p = createProject();
  assert.equal(p.version, PROJECT_VERSION);
  assert.equal(PROJECT_VERSION, 2);
  assert.equal(typeof p.id, 'string');
  assert.deepEqual(p.settings, { showArrows: true, useForm: true, studentMode: false });
  assert.deepEqual(names(p), ['Diagrama 1']);
  assert.equal(p.activeTabId, p.tabs[0].id);
  const tab = getActiveTab(p);
  assert.deepEqual(tab.nodes, []);
  assert.deepEqual(tab.edges, []);
  assert.deepEqual(tab.scenarios, []);
});

test('createTab: id e nome únicos, sem inserir', () => {
  const p = createProject();
  const t = createTab(p);
  assert.notEqual(t.id, p.tabs[0].id);
  assert.equal(t.name, 'Diagrama 2');
  assert.equal(p.tabs.length, 1);
  assert.equal(createTab(p, 'Exercício').name, 'Exercício');
});

test('addTab: insere no fim, ativa e usa o menor número livre', () => {
  const p = createProject();
  addTab(p);
  addTab(p);
  renameTab(p, p.tabs[1].id, 'Outro');
  const t = addTab(p);
  assert.equal(t.name, 'Diagrama 2');
  assert.equal(p.activeTabId, t.id);
  assert.deepEqual(names(p), ['Diagrama 1', 'Outro', 'Diagrama 3', 'Diagrama 2']);
});

test('setActiveTab ignora id inexistente', () => {
  const p = createProject();
  const first = p.activeTabId;
  setActiveTab(p, 'nada');
  assert.equal(p.activeTabId, first);
});

test('renameTab: apara espaços e ignora vazio', () => {
  const p = createProject();
  const id = p.tabs[0].id;
  renameTab(p, id, '  Média  ');
  assert.equal(p.tabs[0].name, 'Média');
  renameTab(p, id, '   ');
  assert.equal(p.tabs[0].name, 'Média');
});

test('duplicateTab: cópia profunda com cenários, logo após, ativa', () => {
  const p = createProject();
  addTab(p);
  const original = p.tabs[0];
  original.nodes.push({ id: 'n1', type: 'start', x: 360, y: 96 });
  original.scenarios.push({ id: 's1', name: 'a', inputs: { x: '1' }, expectedOutputs: ['1'], hideExpected: false });
  const copy = duplicateTab(p, original.id);
  assert.deepEqual(names(p), ['Diagrama 1', 'Diagrama 1 (cópia)', 'Diagrama 2']);
  assert.equal(p.activeTabId, copy.id);
  assert.notEqual(copy.id, original.id);
  copy.scenarios[0].inputs.x = '9';
  copy.nodes[0].x = 999;
  assert.equal(original.scenarios[0].inputs.x, '1');
  assert.equal(original.nodes[0].x, 360);
});

test('removeTab: a ativa do meio passa para a da direita', () => {
  const p = createProject();
  const [a] = p.tabs;
  const b = addTab(p);
  const c = addTab(p);
  setActiveTab(p, b.id);
  assert.equal(removeTab(p, b.id), true);
  assert.equal(p.activeTabId, c.id);
  assert.deepEqual(p.tabs.map((t) => t.id), [a.id, c.id]);
});

test('removeTab: a última da lista ativa passa para a da esquerda', () => {
  const p = createProject();
  const [a] = p.tabs;
  const b = addTab(p);
  assert.equal(removeTab(p, b.id), true);
  assert.equal(p.activeTabId, a.id);
});

test('removeTab: remover aba não ativa mantém a ativa', () => {
  const p = createProject();
  const [a] = p.tabs;
  const b = addTab(p);
  removeTab(p, a.id);
  assert.equal(p.activeTabId, b.id);
});

test('removeTab: a única aba não sai', () => {
  const p = createProject();
  assert.equal(removeTab(p, p.tabs[0].id), false);
  assert.equal(p.tabs.length, 1);
});

test('mergeTabs: duas vezes do mesmo projeto, nomes e ids únicos, cópia independente', () => {
  const p = createProject();
  const other = createProject();
  other.tabs[0].scenarios.push({ id: 's1', name: 'a', inputs: { x: '1' }, expectedOutputs: ['1'], hideExpected: false });
  const active = p.activeTabId;
  assert.equal(mergeTabs(p, other), 1);
  assert.equal(mergeTabs(p, other), 1);
  assert.deepEqual(names(p), ['Diagrama 1', 'Diagrama 1 (2)', 'Diagrama 1 (3)']);
  assert.equal(new Set(p.tabs.map((t) => t.id)).size, 3);
  assert.equal(p.activeTabId, active);
  p.tabs[1].scenarios[0].inputs.x = '9';
  assert.equal(other.tabs[0].scenarios[0].inputs.x, '1');
});

test('subsetProject: id novo, só as abas pedidas na ordem do projeto', () => {
  const p = createProject();
  const b = addTab(p);
  const c = addTab(p);
  b.nodes.push({ id: 'n1', type: 'start', x: 360, y: 96 });
  const sub = subsetProject(p, [c.id, b.id]);
  assert.notEqual(sub.id, p.id);
  assert.deepEqual(sub.tabs.map((t) => t.id), [b.id, c.id]);
  assert.equal(sub.activeTabId, b.id);
  assert.deepEqual(sub.settings, p.settings);
  sub.tabs[0].nodes[0].x = 1;
  assert.equal(b.nodes[0].x, 360);
});

test('serialize/deserialize ida e volta', () => {
  const p = createProject();
  addTab(p);
  assert.deepEqual(deserializeProject(serializeProject(p)), p);
});

test('deserializeProject recusa o que não é projeto v2', () => {
  for (const bad of ['lixo', 'null', '{"version":1,"nodes":[]}', '{"version":2,"tabs":[]}', '{"version":2}']) {
    assert.throws(() => deserializeProject(bad), { message: NOT_PROJECT });
  }
});

test('deserializeProject normaliza dados vindos de fora (plugin)', () => {
  const p = deserializeProject(JSON.stringify({
    version: 2,
    id: 'x',
    activeTabId: 'nada',
    tabs: [{
      id: 't1',
      name: 'Ex',
      nodes: [{ id: 'n1', type: 'action', x: 0, y: 0, verb: 'exibir', text: 5 }, { id: 'n2', type: 'end', name: 'Fim', x: 1, y: 2 }],
      edges: [],
      scenarios: [{ id: 's1', name: 'x', inputs: { idade: 17 }, expectedEnd: 'Fim' }],
    }],
  }));
  const tab = p.tabs[0];
  assert.equal(p.activeTabId, 't1');
  assert.deepEqual(p.settings, { showArrows: true, useForm: true, studentMode: false });
  assert.equal(tab.nodes[0].text, '5');
  assert.ok(!('name' in tab.nodes[1]));
  assert.deepEqual(tab.scenarios[0], { id: 's1', name: 'x', inputs: { idade: '17' }, expectedOutputs: [], hideExpected: false });
});

test('deserializeProject recusa nós e linhas malformados', () => {
  const tab = (over) => JSON.stringify({ version: 2, tabs: [{ id: 't1', name: 'a', nodes: [], edges: [], ...over }] });
  for (const bad of [
    tab({ edges: [null] }),
    tab({ edges: [{ id: 'e1', from: 'n1' }] }),
    tab({ nodes: [null] }),
    tab({ nodes: [{ type: 'start', x: 0, y: 0 }] }),
    tab({ nodes: [{ id: 'n1', type: 'foo', x: 0, y: 0 }] }),
  ]) {
    assert.throws(() => deserializeProject(bad), { message: NOT_PROJECT });
  }
});

test('deserializeProject dá ids novos para abas repetidas', () => {
  const p = deserializeProject(JSON.stringify({
    version: 2,
    tabs: [{ id: 'a', name: 'x', nodes: [], edges: [] }, { id: 'a', name: 'y', nodes: [], edges: [] }],
  }));
  assert.equal(new Set(p.tabs.map((t) => t.id)).size, 2);
});

test('aba nova começa vazia', () => {
  const p = createProject();
  assert.deepEqual(addTab(p).nodes, []);
});

test('lados escolhidos e trecho do meio sobrevivem a salvar e abrir', () => {
  const p = createProject();
  p.tabs[0].nodes.push({ id: 'n1', type: 'action', x: 0, y: 0 }, { id: 'n2', type: 'action', x: 0, y: 200 });
  p.tabs[0].edges.push({ id: 'e1', from: 'n1', to: 'n2', fromSide: 'right', toSide: 'top', mid: 50 });
  const back = deserializeProject(serializeProject(p));
  assert.deepEqual(back.tabs[0].edges[0], { id: 'e1', from: 'n1', to: 'n2', fromSide: 'right', toSide: 'top', mid: 50 });
  const bad = deserializeProject(JSON.stringify({
    version: 2,
    tabs: [{ id: 't1', name: 'a', nodes: [], edges: [{ id: 'e1', from: 'a', to: 'b', fromSide: 'meio', mid: 'x' }] }],
  }));
  assert.deepEqual(bad.tabs[0].edges[0], { id: 'e1', from: 'a', to: 'b' });
});

test('w/h inválidos são removidos e grandes são limitados', () => {
  const p = createProject();
  p.tabs[0].nodes.push({ id: 'a', type: 'action', x: 0, y: 0, w: 'x', h: 50 });
  p.tabs[0].nodes.push({ id: 'b', type: 'action', x: 0, y: 0, w: 9999, h: 9999 });
  const back = deserializeProject(serializeProject(p));
  const [a, b] = back.tabs[0].nodes;
  assert.equal('w' in a || 'h' in a, false);
  assert.equal(b.w, 480);
  assert.equal(b.h, 320);
});

test('w/h sobrevivem ao salvar e abrir', () => {
  const p = createProject();
  p.tabs[0].nodes.push({ id: 'a', type: 'action', x: 0, y: 0, w: 240, h: 96 });
  const [a] = deserializeProject(serializeProject(p)).tabs[0].nodes;
  assert.equal(a.w, 240);
  assert.equal(a.h, 96);
});

test('aba nova começa com regra vazia', () => {
  assert.equal(createProject().tabs[0].rule, '');
});

test('arquivo sem regra nem modo aluno abre com regra vazia e modo normal', () => {
  const p = createProject();
  delete p.tabs[0].rule;
  delete p.settings.studentMode;
  const back = deserializeProject(serializeProject(p));
  assert.equal(back.tabs[0].rule, '');
  assert.equal(back.settings.studentMode, false);
});

test('regra sobrevive a salvar e abrir', () => {
  const p = createProject();
  p.tabs[0].rule = '<p><strong>Maior</strong> de idade</p>';
  assert.equal(deserializeProject(serializeProject(p)).tabs[0].rule, '<p><strong>Maior</strong> de idade</p>');
});

test('regra não-texto vira texto', () => {
  const p = createProject();
  p.tabs[0].rule = 42;
  assert.equal(deserializeProject(serializeProject(p)).tabs[0].rule, '42');
});

test('studentMode sobrevive a salvar e abrir', () => {
  const p = createProject();
  p.settings.studentMode = true;
  assert.equal(deserializeProject(serializeProject(p)).settings.studentMode, true);
});

test('subsetProject liga o modo aluno', () => {
  const p = createProject();
  const sub = subsetProject(p, [p.tabs[0].id], { studentMode: true });
  assert.equal(sub.settings.studentMode, true);
  assert.equal(p.settings.studentMode, false);
  assert.equal(subsetProject(p, [p.tabs[0].id]).settings.studentMode, false);
});

test('subsetProject de projeto em modo aluno continua em modo aluno mesmo sem pedir', () => {
  const p = createProject();
  p.settings.studentMode = true;
  assert.equal(subsetProject(p, [p.tabs[0].id], { studentMode: false }).settings.studentMode, true);
});

test('duplicar e trazer abas levam a regra', () => {
  const p = createProject();
  p.tabs[0].rule = '<p>regra</p>';
  const copy = duplicateTab(p, p.tabs[0].id);
  assert.equal(copy.rule, '<p>regra</p>');
  const other = createProject();
  mergeTabs(other, p);
  assert.equal(other.tabs[1].rule, '<p>regra</p>');
});

test('trazer abas recusa um arquivo em modo aluno', () => {
  const exercise = createProject();
  exercise.settings.studentMode = true;
  exercise.tabs[0].rule = '<p>enunciado</p>';
  const p = createProject();
  assert.equal(mergeTabs(p, exercise), 0);
  assert.equal(p.tabs.length, 1);
});
