import { validate } from '../engine/validator.js';
import { getActiveTab, setActiveTab } from '../model/project.js';

// Estado da interface: projeto (com a aba ativa como "diagrama atual"), seleção,
// problemas de validação da aba ativa e modo (editar/executar).
// Ouvintes recebem o motivo da mudança:
// 'diagram' (aba ativa editada) | 'project' (abas/configurações) | 'tab' (outra aba ativa)
// | 'selection' | 'mode' | 'replace' (outro projeto).
export function createStore(project) {
  const listeners = new Set();
  const store = {
    project,
    selection: { nodeId: null, edgeId: null },
    issues: [],
    mode: 'edit',

    get() {
      return getActiveTab(store.project);
    },

    get settings() {
      return store.project.settings;
    },

    update(fn) {
      fn(store.get());
      revalidate();
      emit('diagram');
    },

    updateProject(fn) {
      const before = store.project.activeTabId;
      fn(store.project);
      const changedTab = store.project.activeTabId !== before;
      if (changedTab) store.selection = { nodeId: null, edgeId: null };
      revalidate();
      emit(changedTab ? 'tab' : 'project');
    },

    setActiveTab(id) {
      if (store.mode === 'run' || id === store.project.activeTabId) return;
      setActiveTab(store.project, id);
      store.selection = { nodeId: null, edgeId: null };
      revalidate();
      emit('tab');
    },

    replace(next) {
      const issues = validate(getActiveTab(next)); // lança antes de trocar se o projeto estiver quebrado
      store.project = next;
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
