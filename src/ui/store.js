import { validate } from '../engine/validator.js';

// Estado da interface: diagrama, seleção, problemas de validação e modo (editar/executar).
// Ouvintes recebem o motivo da mudança: 'diagram' | 'selection' | 'mode' | 'replace'.
export function createStore(diagram) {
  const listeners = new Set();
  const store = {
    diagram,
    selection: { nodeId: null, edgeId: null },
    issues: validate(diagram),
    mode: 'edit',

    get() {
      return store.diagram;
    },

    update(fn) {
      fn(store.diagram);
      store.issues = validate(store.diagram);
      emit('diagram');
    },

    replace(next) {
      store.diagram = next;
      store.selection = { nodeId: null, edgeId: null };
      store.issues = validate(next);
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

  function emit(reason) {
    for (const fn of listeners) fn(reason);
  }

  return store;
}
