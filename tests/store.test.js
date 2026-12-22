import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStore } from '../src/ui/store.js';
import { createProject } from '../src/model/project.js';

test('replace com projeto quebrado não troca o projeto atual', () => {
  const store = createStore(createProject());
  const before = store.project;
  const broken = createProject();
  broken.tabs[0].nodes.push({ id: 'n1', type: 'start', x: 0, y: 0 });
  broken.tabs[0].edges.push(null);
  const reasons = [];
  store.subscribe((r) => reasons.push(r));
  assert.throws(() => store.replace(broken));
  assert.equal(store.project, before);
  assert.deepEqual(reasons, []);
});

import { addNode, removeNodes } from '../src/model/diagram.js';
import { addTab } from '../src/model/project.js';

function clockStore() {
  let t = 0;
  const project = createProject();
  project.tabs[0].nodes = [];
  const store = createStore(project, { now: () => t });
  return { store, tick: (ms) => { t += ms; } };
}
const nodeCount = (store) => store.get().nodes.length;

test('desfazer e refazer uma mudança', () => {
  const { store } = clockStore();
  const reasons = [];
  store.subscribe((r) => reasons.push(r));
  assert.equal(store.canUndo, false);
  store.update((d) => addNode(d, 'action'));
  assert.equal(store.canUndo, true);
  assert.equal(store.undo(), true);
  assert.equal(nodeCount(store), 0);
  assert.equal(reasons.at(-1), 'history');
  assert.equal(store.canRedo, true);
  assert.equal(store.redo(), true);
  assert.equal(nodeCount(store), 1);
});

test('mudanças do mesmo grupo seguidas viram um passo', () => {
  const { store, tick } = clockStore();
  store.update((d) => addNode(d, 'action'), { group: 'texto:n1' });
  tick(300);
  store.update((d) => addNode(d, 'action'), { group: 'texto:n1' });
  store.undo();
  assert.equal(nodeCount(store), 0);
  assert.equal(store.canUndo, false);
});

test('endGroup encerra o grupo mesmo com o mesmo nome', () => {
  const { store } = clockStore();
  store.update((d) => addNode(d, 'action'), { group: 'move:n1' });
  store.endGroup();
  store.update((d) => addNode(d, 'action'), { group: 'move:n1' });
  store.undo();
  assert.equal(nodeCount(store), 1);
});

test('mesmo grupo depois de 1 s vira passo novo', () => {
  const { store, tick } = clockStore();
  store.update((d) => addNode(d, 'action'), { group: 'texto:n1' });
  tick(1500);
  store.update((d) => addNode(d, 'action'), { group: 'texto:n1' });
  store.undo();
  assert.equal(nodeCount(store), 1);
});

test('trocar de aba e selecionar não entram no histórico', () => {
  const { store } = clockStore();
  store.updateProject((p) => addTab(p));
  const [a, b] = store.project.tabs;
  store.setActiveTab(a.id);
  store.setSelection({ nodeId: 'x' });
  store.undo();
  assert.equal(store.project.tabs.length, 1);
  assert.ok(b);
});

test('desfazer volta para a aba onde a mudança aconteceu', () => {
  const { store } = clockStore();
  store.updateProject((p) => addTab(p));
  const [a, b] = store.project.tabs;
  const before = nodeCount(store);
  store.update((d) => addNode(d, 'action'));
  store.setActiveTab(a.id);
  store.undo();
  assert.equal(store.project.activeTabId, b.id);
  assert.equal(nodeCount(store), before);
});

test('histórico guarda no máximo 100 passos', () => {
  const { store } = clockStore();
  for (let i = 0; i < 105; i++) store.update((d) => addNode(d, 'action'));
  let undos = 0;
  while (store.undo()) undos++;
  assert.equal(undos, 100);
  assert.equal(nodeCount(store), 5);
});

test('mudança nova apaga o refazer', () => {
  const { store } = clockStore();
  store.update((d) => addNode(d, 'action'));
  store.undo();
  store.update((d) => addNode(d, 'decision'));
  assert.equal(store.canRedo, false);
});

test('desfazer um replace volta também o arquivo aberto', () => {
  const { store } = clockStore();
  store.setFileHandle('A');
  const other = createProject();
  store.replace(other, { fileHandle: 'B' });
  assert.equal(store.fileHandle, 'B');
  assert.equal(store.project, other);
  store.undo();
  assert.equal(store.fileHandle, 'A');
  assert.notEqual(store.project.id, other.id);
  store.redo();
  assert.equal(store.fileHandle, 'B');
});

test('desfazer não funciona durante a execução', () => {
  const { store } = clockStore();
  store.update((d) => addNode(d, 'action'));
  store.setMode('run');
  assert.equal(store.undo(), false);
  assert.equal(nodeCount(store), 1);
});

test('desfazer limpa a seleção', () => {
  const { store } = clockStore();
  store.update((d) => addNode(d, 'action'));
  store.setSelection({ nodeId: 'n1' });
  store.undo();
  assert.deepEqual(store.selection, { nodeIds: [], edgeId: null });
});

test('setSelection com nodeId vira lista', () => {
  const { store } = clockStore();
  store.setSelection({ nodeId: 'n1' });
  assert.deepEqual(store.selection, { nodeIds: ['n1'], edgeId: null });
  assert.equal(store.selectedNodeId, 'n1');
});

test('selecionar linha limpa nós', () => {
  const { store } = clockStore();
  store.setSelection({ nodeIds: ['n1', 'n2'] });
  store.setSelection({ edgeId: 'e1' });
  assert.deepEqual(store.selection, { nodeIds: [], edgeId: 'e1' });
});

test('selectedNodeId só com um nó', () => {
  const { store } = clockStore();
  store.setSelection({ nodeIds: ['n1', 'n2'] });
  assert.equal(store.selectedNodeId, null);
  store.setSelection({});
  assert.equal(store.selectedNodeId, null);
});

test('apagar vários é um passo de desfazer', () => {
  const { store } = clockStore();
  store.update((d) => { addNode(d, 'action'); addNode(d, 'action'); addNode(d, 'action'); });
  store.update((d) => removeNodes(d, ['n1', 'n2']));
  assert.equal(nodeCount(store), 1);
  store.undo();
  assert.equal(nodeCount(store), 3);
});

test('arraste é um passo só, mesmo com pausa longa no meio', () => {
  const { store, tick } = clockStore();
  store.update((d) => addNode(d, 'action'));
  store.update((d) => { d.nodes[0].x = 10; }, { group: 'move:n1', gesture: true });
  tick(5000);
  store.update((d) => { d.nodes[0].x = 20; }, { group: 'move:n1', gesture: true });
  store.endGroup();
  store.undo();
  assert.equal(store.get().nodes[0].x, 0);
});

test('salvar depois de mudanças: desfazer não esquece o arquivo do mesmo projeto', () => {
  const { store } = clockStore();
  store.update((d) => addNode(d, 'action'));
  store.setFileHandle('aula.html');
  store.undo();
  assert.equal(store.fileHandle, 'aula.html');
  store.redo();
  assert.equal(store.fileHandle, 'aula.html');
});

test('mudança que não muda nada não vira passo de desfazer', () => {
  const { store } = clockStore();
  store.update((d) => addNode(d, 'action'));
  store.update(() => {});
  store.updateProject(() => {});
  store.undo();
  assert.equal(nodeCount(store), 0);
  assert.equal(store.canUndo, false);
});
