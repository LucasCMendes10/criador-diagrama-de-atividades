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
  function record(group, gesture = false) {
    const t = now();
    const joins = group && lastGroup && lastGroup.name === group
      && (gesture || t - lastGroup.at < GROUP_WINDOW_MS);
    lastGroup = group ? { name: group, at: t } : null;
    if (joins) return;
    undoStack.push(snapshot());
    if (undoStack.length > HISTORY_LIMIT) undoStack.shift();
    redoStack.length = 0;
  }

  function restore(step) {
    store.project = step.project;
    store.fileHandle = step.fileHandle;
    store.selection = { nodeId: null, edgeId: null };
    lastGroup = null;
    revalidate();
    emit('history');
  }

  const store = {
    project,
    selection: { nodeId: null, edgeId: null },
    issues: [],
    mode: 'edit',
    fileHandle: null,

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
      record(group, gesture);
      fn(store.get());
      revalidate();
      emit('diagram');
    },

    updateProject(fn, { group, gesture } = {}) {
      record(group, gesture);
      const before = store.project.activeTabId;
      fn(store.project);
      const changedTab = store.project.activeTabId !== before;
      if (changedTab) store.selection = { nodeId: null, edgeId: null };
      revalidate();
      emit(changedTab ? 'tab' : 'project');
    },

    endGroup() {
      lastGroup = null;
    },

    undo() {
      if (store.mode === 'run' || undoStack.length === 0) return false;
      redoStack.push(snapshot());
      restore(undoStack.pop());
      return true;
    },

    redo() {
      if (store.mode === 'run' || redoStack.length === 0) return false;
      undoStack.push(snapshot());
      restore(redoStack.pop());
      return true;
    },

    setFileHandle(handle) {
      store.fileHandle = handle ?? null;
    },

    setActiveTab(id) {
      if (store.mode === 'run' || id === store.project.activeTabId) return;
      setActiveTab(store.project, id);
      store.selection = { nodeId: null, edgeId: null };
      lastGroup = null;
      revalidate();
      emit('tab');
    },

    replace(next, opts = {}) {
      const issues = validate(getActiveTab(next)); // lança antes de trocar se o projeto estiver quebrado
      record(null);
      store.project = next;
      if ('fileHandle' in opts) store.fileHandle = opts.fileHandle ?? null;
      store.selection = { nodeId: null, edgeId: null };
      store.issues = issues;
      emit('replace');
    },

    setSelection(sel) {
      store.selection = { nodeId: null, edgeId: null, ...sel };
      emit('selection');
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
