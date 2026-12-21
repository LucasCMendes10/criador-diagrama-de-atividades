import { getNode, connect, connectionMessage, newEdgeLabel } from '../model/diagram.js';
import { svgEl, handlePosition } from './canvas.js';
import { showToast } from './toast.js';

// Ligar elementos de dois jeitos:
// 1) arrastar a partir da alça até outro elemento (a linha segue o cursor);
// 2) clicar na alça e depois clicar no outro elemento.
export function installConnect(canvas, store) {
  const { svg, overlayLayer } = canvas;
  const wrap = svg.parentElement;
  let pending = null; // { fromId, sx, sy, moved, clickMode, ghost }
  let menu = null;

  function nodeAt(clientX, clientY) {
    const el = document.elementFromPoint(clientX, clientY);
    const g = el?.closest?.('.node');
    return g && svg.contains(g) ? g.dataset.id : null;
  }

  function setDropTarget(id) {
    svg.querySelectorAll('.node.drop-target').forEach((g) => g.classList.remove('drop-target'));
    if (id && id !== pending?.fromId) canvas.nodeElement(id)?.classList.add('drop-target');
  }

  function drawGhost(clientX, clientY) {
    const from = getNode(store.get(), pending.fromId);
    if (!from) return;
    const h = handlePosition(from);
    const p = canvas.toBoard(clientX, clientY);
    pending.ghost.setAttribute('x1', from.x + h.x);
    pending.ghost.setAttribute('y1', from.y + h.y);
    pending.ghost.setAttribute('x2', p.x);
    pending.ghost.setAttribute('y2', p.y);
  }

  function markSource(on) {
    const el = canvas.nodeElement(pending.fromId);
    if (el) el.classList.toggle('connect-source', on);
  }

  function cancel() {
    if (!pending) return;
    markSource(false);
    pending.ghost.remove();
    setDropTarget(null);
    svg.classList.remove('connecting');
    pending = null;
  }

  function closeMenu() {
    menu?.remove();
    menu = null;
  }

  function finish(fromId, toId, clientX, clientY) {
    const d = store.get();
    const a = getNode(d, fromId);
    const b = getNode(d, toId);
    if (!a || !b || a.id === b.id) return;
    // A linha pode ser invertida pelo modelo (saída → x, x → entrada); o rótulo é do losango de origem real.
    const realFrom = a.type === 'end' || b.type === 'start' ? b : a;
    const label = newEdgeLabel(d, realFrom.id);
    if (label === 'ask') {
      askLabel(clientX, clientY, (chosen) => apply(fromId, toId, chosen));
    } else {
      apply(fromId, toId);
    }
  }

  function apply(fromId, toId, label) {
    let result;
    store.update((d) => { result = connect(d, fromId, toId, label); });
    if (!result.ok) showToast(connectionMessage(result.reason));
  }

  function askLabel(clientX, clientY, onChoose) {
    closeMenu();
    const rect = wrap.getBoundingClientRect();
    menu = document.createElement('div');
    menu.className = 'label-menu';
    menu.setAttribute('role', 'dialog');
    menu.setAttribute('aria-label', 'Esta saída do losango é true ou false?');
    menu.style.left = `${clientX - rect.left + 8}px`;
    menu.style.top = `${clientY - rect.top + 8}px`;
    for (const value of ['true', 'false']) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'btn';
      btn.textContent = value;
      btn.addEventListener('click', () => { closeMenu(); onChoose(value); });
      menu.append(btn);
    }
    wrap.append(menu);
    menu.querySelector('button').focus();
  }

  // Captura: roda antes do canvas, que ignora eventos com defaultPrevented.
  svg.addEventListener('pointerdown', (ev) => {
    if (ev.button !== 0 || store.mode !== 'edit') return;
    closeMenu();
    if (pending?.clickMode) {
      ev.preventDefault();
      ev.stopPropagation();
      const target = nodeAt(ev.clientX, ev.clientY);
      const fromId = pending.fromId;
      cancel();
      if (target && target !== fromId) finish(fromId, target, ev.clientX, ev.clientY);
      return;
    }
    const handle = ev.target.closest?.('.handle');
    if (!handle) return;
    ev.preventDefault();
    ev.stopPropagation();
    const ghost = svgEl('line', { class: 'ghost-line' });
    overlayLayer.append(ghost);
    pending = { fromId: handle.dataset.handle, sx: ev.clientX, sy: ev.clientY, moved: false, clickMode: false, ghost };
    store.setSelection({ nodeId: pending.fromId });
    markSource(true);
    svg.classList.add('connecting');
    drawGhost(ev.clientX, ev.clientY);
    svg.setPointerCapture(ev.pointerId);
  }, true);

  svg.addEventListener('pointermove', (ev) => {
    if (!pending) return;
    if (Math.abs(ev.clientX - pending.sx) + Math.abs(ev.clientY - pending.sy) > 4) pending.moved = true;
    drawGhost(ev.clientX, ev.clientY);
    setDropTarget(nodeAt(ev.clientX, ev.clientY));
  });

  svg.addEventListener('pointerup', (ev) => {
    if (!pending || pending.clickMode) return;
    if (svg.hasPointerCapture(ev.pointerId)) svg.releasePointerCapture(ev.pointerId);
    if (!pending.moved) {
      // Clique na alça: agora é só clicar no outro elemento.
      pending.clickMode = true;
      markSource(true);
      showToast('Clique no elemento que vai receber a linha (Esc cancela)');
      return;
    }
    const target = nodeAt(ev.clientX, ev.clientY);
    const fromId = pending.fromId;
    cancel();
    if (target && target !== fromId) finish(fromId, target, ev.clientX, ev.clientY);
  });

  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape') { cancel(); closeMenu(); }
  });

  // O quadro é redesenhado a cada mudança: reaplica o destaque da origem.
  store.subscribe((reason) => {
    // Trocar de aba ou de projeto cancela uma ligação em andamento (os ids se repetem entre abas).
    if (reason === 'tab' || reason === 'replace') { cancel(); closeMenu(); }
    if (pending) {
      markSource(true);
      if (!pending.ghost.isConnected) overlayLayer.append(pending.ghost);
    }
    if (store.mode !== 'edit') { cancel(); closeMenu(); }
  });
}
