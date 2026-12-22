import { copyNodes, pasteClip, clipBounds, removeNodes } from '../model/diagram.js';
import { showToast } from './toast.js';

const PASTE_STEP = 24;
const PASTE_GRID = 12;

const NON_TEXT_INPUTS = ['checkbox', 'radio', 'range', 'button', 'submit', 'reset', 'color', 'file', 'image'];

// Elemento onde se digita texto (aí as teclas são do campo, não do quadro).
export function isTextEntry(el) {
  if (!el) return false;
  if (el.isContentEditable || el.tagName === 'TEXTAREA') return true;
  return el.tagName === 'INPUT' && !NON_TEXT_INPUTS.includes(el.type);
}

// Atalhos de teclado do quadro valem fora de campos de texto, sem janela aberta e no modo editar.
export function boardShortcutAllowed(ev, store) {
  if (store.mode !== 'edit') return false;
  if (isTextEntry(ev.target)) return false;
  return !document.querySelector('dialog[open]');
}

// Texto marcado com o mouse (ex.: a saída do programa): Ctrl+C/Ctrl+A ficam com o navegador.
const hasTextSelection = () => Boolean(window.getSelection?.()?.toString());
const focusOnBoard = () => {
  const el = document.activeElement;
  return !el || el === document.body || Boolean(el.closest?.('.board-wrap'));
};

// Área de transferência interna da página: vale entre as abas do projeto aberto.
export function createClipboard(store, canvas) {
  let clip = null;
  let pasteCount = 0;

  function copy() {
    const ids = store.selection.nodeIds;
    if (!ids.length) return false;
    clip = copyNodes(store.get(), ids);
    pasteCount = 0;
    return true;
  }

  function cut() {
    if (!copy()) return;
    const ids = store.selection.nodeIds;
    store.update((d) => removeNodes(d, ids));
    store.setSelection({});
  }

  // at: ponto do quadro onde fica o canto superior esquerdo do grupo (botão direito);
  // sem ele, cola deslocado 24 px a mais a cada colagem.
  function paste(at) {
    if (!clip || store.mode !== 'edit') return;
    let dx;
    let dy;
    if (at) {
      const { minX, minY } = clipBounds(clip);
      dx = Math.round((at.x - minX) / PASTE_GRID) * PASTE_GRID;
      dy = Math.round((at.y - minY) / PASTE_GRID) * PASTE_GRID;
    } else {
      pasteCount += 1;
      dx = PASTE_STEP * pasteCount;
      dy = PASTE_STEP * pasteCount;
    }
    let result;
    store.update((d) => { result = pasteClip(d, clip, { dx, dy }); });
    store.setSelection({ nodeIds: result.nodeIds });
    if (result.skippedEnd) showToast('Esta aba já tem um círculo de saída; ele não foi colado');
  }

  function selectAll() {
    store.setSelection({ nodeIds: store.get().nodes.map((n) => n.id) });
  }

  document.addEventListener('keydown', (ev) => {
    if (!(ev.ctrlKey || ev.metaKey) || ev.altKey || ev.shiftKey) return;
    if (!boardShortcutAllowed(ev, store)) return;
    const key = ev.key.toLowerCase();
    if ((key === 'c' || key === 'x') && hasTextSelection()) return;
    if (key === 'c') { if (copy()) ev.preventDefault(); }
    else if (key === 'x') { if (store.selection.nodeIds.length) { ev.preventDefault(); cut(); } }
    else if (key === 'v') { if (clip) { ev.preventDefault(); paste(); } }
    else if (key === 'a' && focusOnBoard()) { ev.preventDefault(); selectAll(); }
  });

  return { copy, cut, paste, selectAll, hasContent: () => Boolean(clip) };
}
