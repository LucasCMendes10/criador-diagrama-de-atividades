import { validate } from '../engine/validator.js';
import { getActiveTab, setActiveTab } from '../model/project.js';

const HISTORY_LIMIT = 100;
const GROUP_WINDOW_MS = 1000;

// Estado da interface: projeto (com a aba ativa como "diagrama atual"), seleção,
// problemas de validação da aba ativa, modo (editar/executar), arquivo aberto e histórico.
// Ouvintes recebem o motivo da mudança:
// 'diagram' (aba ativa editada) | 'project' (abas/configurações) | 'tab' (outra aba ativa)
// | 'selection' | 'mode' | 'replace' (outro projeto) | 'history' (desfazer/refazer).
export function createStore(project, { now = () => Date.now() } = {}) {
  const listeners = new Set();
  const undoStack = []; // passos: { project, fileHandle }
  const redoStack = [];
  let lastGroup = null; // { name, at }

  const snapshot = () => ({ project: structuredClone(store.project), fileHandle: store.fileHandle });

  // Guarda o estado atual antes de uma mudança (ou junta com o passo anterior do mesmo grupo).
  // gesture: arraste em andamento, junta sem limite de tempo até endGroup().
  // Devolve uma função que desfaz o registro se a mudança acabar não mudando nada.
  function record(group, gesture = false) {
    const t = now();
    const joins = group && lastGroup && lastGroup.name === group
      && (gesture || t - lastGroup.at < GROUP_WINDOW_MS);
    lastGroup = group ? { name: group, at: t } : null;
    if (joins) return () => {};
    const before = JSON.stringify(store.project);
    const savedRedo = redoStack.splice(0);
    undoStack.push(snapshot());
    if (undoStack.length > HISTORY_LIMIT) undoStack.shift();
    return () => {
      if (JSON.stringify(store.project) !== before) return;
      undoStack.pop();
      redoStack.push(...savedRedo);
      lastGroup = null;
    };
  }

  function restore(step) {
    store.project = step.project;
    store.fileHandle = step.fileHandle;
    store.selection = { nodeIds: [], edgeId: null };
    lastGroup = null;
    revalidate();
    emit('history');
  }

  const store = {
    project,
    selection: { nodeIds: [], edgeId: null },
    issues: [],
    mode: 'edit',
    fileHandle: null,
    gestureActive: false, // arraste em andamento: desfazer espera soltar o mouse

    get() {
      return getActiveTab(store.project);
    },

    get settings() {
      return store.project.settings;
    },

    get canUndo() {
      return undoStack.length > 0;
    },

    get canRedo() {
      return redoStack.length > 0;
    },

    update(fn, { group, gesture } = {}) {
      const settle = record(group, gesture);
      fn(store.get());
      settle();
      revalidate();
      emit('diagram');
    },

    updateProject(fn, { group, gesture } = {}) {
      const settle = record(group, gesture);
      const before = store.project.activeTabId;
      fn(store.project);
      settle();
      const changedTab = store.project.activeTabId !== before;
      if (changedTab) store.selection = { nodeIds: [], edgeId: null };
      revalidate();
      emit(changedTab ? 'tab' : 'project');
    },

    endGroup() {
      lastGroup = null;
    },

    undo() {
      if (store.mode === 'run' || store.gestureActive || undoStack.length === 0) return false;
      redoStack.push(snapshot());
      restore(undoStack.pop());
      return true;
    },

    redo() {
      if (store.mode === 'run' || store.gestureActive || redoStack.length === 0) return false;
      undoStack.push(snapshot());
      restore(redoStack.pop());
      return true;
    },

    // O arquivo vale para todos os passos do mesmo projeto (desfazer não o esquece);
    // passos de outro projeto (antes de um Abrir/Novo) mantêm o arquivo deles.
    setFileHandle(handle) {
      store.fileHandle = handle ?? null;
      for (const step of [...undoStack, ...redoStack]) {
        if (step.project.id === store.project.id) step.fileHandle = store.fileHandle;
      }
    },

    setActiveTab(id) {
      if (store.mode === 'run' || id === store.project.activeTabId) return;
      setActiveTab(store.project, id);
      store.selection = { nodeIds: [], edgeId: null };
      lastGroup = null;
      revalidate();
      emit('tab');
    },

    replace(next, opts = {}) {
      const issues = validate(getActiveTab(next)); // lança antes de trocar se o projeto estiver quebrado
      record(null);
      store.project = next;
      if ('fileHandle' in opts) store.fileHandle = opts.fileHandle ?? null;
      store.selection = { nodeIds: [], edgeId: null };
      store.issues = issues;
      emit('replace');
    },

    // sel: { nodeIds } | { nodeId } | { edgeId } | {} (nada selecionado).
    setSelection(sel = {}) {
      const nodeIds = sel.nodeIds ? [...new Set(sel.nodeIds)] : sel.nodeId ? [sel.nodeId] : [];
      store.selection = { nodeIds: sel.edgeId ? [] : nodeIds, edgeId: sel.edgeId ?? null };
      emit('selection');
    },

    // Id do elemento selecionado quando há exatamente um; senão null.
    get selectedNodeId() {
      return store.selection.nodeIds.length === 1 ? store.selection.nodeIds[0] : null;
    },

    setMode(mode) {
      store.mode = mode;
      emit('mode');
    },

    subscribe(fn) {
      listeners.add(fn);
      return () => listeners.delete(fn);
    },
  };

  function revalidate() {
    store.issues = validate(store.get());
  }

  function emit(reason) {
    for (const fn of listeners) fn(reason);
  }

  revalidate();
  return store;
}
