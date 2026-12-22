import { getNode, connect, connectionMessage, newEdgeLabel } from '../model/diagram.js';
import { svgEl } from './canvas.js';
import { nodePort, nearestSide, dropSide } from './geometry.js';
import { showToast } from './toast.js';

// Ligar elementos de dois jeitos:
// 1) arrastar a partir de uma alça até outro elemento (a linha segue o cursor);
// 2) clicar na alça e depois clicar no outro elemento.
// A linha sai pelo lado da alça puxada e chega pelo lado do destino mais perto de onde foi solta.
// Com uma linha selecionada: arrastar um marcador de ponta troca o lado; arrastar a alça do
// meio move o trecho do meio.
export function installConnect(canvas, store) {
  const { svg, overlayLayer } = canvas;
  const wrap = svg.parentElement;
  let pending = null; // { fromId, fromSide, sx, sy, moved, clickMode, ghost }
  let edgeDrag = null; // { kind: 'end'|'mid', edgeId, end?, axis?, marker? }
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
    const h = nodePort(from, pending.fromSide);
    const p = canvas.toBoard(clientX, clientY);
    pending.ghost.setAttribute('x1', h.x);
    pending.ghost.setAttribute('y1', h.y);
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

  function finish(fromId, fromSide, toId, clientX, clientY) {
    const d = store.get();
    const a = getNode(d, fromId);
    const b = getNode(d, toId);
    if (!a || !b || a.id === b.id) return;
    // Soltar no meio do destino deixa a chegada automática; perto de uma borda escolhe o lado.
    const toSide = dropSide(b, canvas.toBoard(clientX, clientY)) ?? undefined;
    // A linha pode ser invertida pelo modelo (saída → x, x → entrada); o rótulo é do losango de origem real.
    const realFrom = a.type === 'end' || b.type === 'start' ? b : a;
    const label = newEdgeLabel(d, realFrom.id);
    if (label === 'ask') {
      askLabel(clientX, clientY, (chosen) => apply(fromId, toId, chosen, fromSide, toSide));
    } else {
      apply(fromId, toId, undefined, fromSide, toSide);
    }
  }

  function apply(fromId, toId, label, fromSide, toSide) {
    // Testa numa cópia antes: uma ligação recusada não vira passo de desfazer.
    const probe = connect(structuredClone(store.get()), fromId, toId, label);
    if (!probe.ok) { showToast(connectionMessage(probe.reason)); return; }
    store.update((d) => {
      const { edge } = connect(d, fromId, toId, label);
      // O modelo pode inverter a linha (saída → x vira x → saída): os lados vão junto.
      const inverted = edge.from !== fromId;
      if (fromSide) edge[inverted ? 'toSide' : 'fromSide'] = fromSide;
      if (toSide) edge[inverted ? 'fromSide' : 'toSide'] = toSide;
    });
  }

  // Fixa os lados atuais da rota na linha, para o formato não mudar ao editar.
  function lockSides(edge) {
    const route = canvas.routeInfo(edge.id);
    if (!route) return;
    edge.fromSide = edge.fromSide ?? route.exitSide;
    edge.toSide = edge.toSide ?? route.entrySide;
  }

  function startEdgeDrag(ev, target) {
    ev.preventDefault();
    ev.stopPropagation();
    if (target.classList.contains('edge-end')) {
      edgeDrag = { kind: 'end', edgeId: target.dataset.edge, end: target.dataset.edgeEnd, marker: target };
    } else {
      edgeDrag = { kind: 'mid', edgeId: target.dataset.edgeMid, axis: target.dataset.axis };
    }
    store.gestureActive = true;
    svg.setPointerCapture(ev.pointerId);
  }

  // Arraste interrompido pelo navegador (pointercancel): encerra sem aplicar a ponta.
  function abortEdgeDrag() {
    if (!edgeDrag) return;
    edgeDrag = null;
    store.gestureActive = false;
    store.endGroup();
    canvas.render();
  }

  function moveEdgeDrag(ev) {
    const p = canvas.toBoard(ev.clientX, ev.clientY);
    if (edgeDrag.kind === 'end') {
      edgeDrag.marker.setAttribute('cx', p.x);
      edgeDrag.marker.setAttribute('cy', p.y);
      return;
    }
    const value = Math.round(edgeDrag.axis === 'x' ? p.x : p.y);
    store.update((d) => {
      const edge = d.edges.find((e) => e.id === edgeDrag.edgeId);
      if (!edge) return;
      lockSides(edge);
      edge.mid = value;
    }, { group: `mid:${edgeDrag.edgeId}`, gesture: true });
  }

  function endEdgeDrag(ev) {
    const drag = edgeDrag;
    edgeDrag = null;
    store.gestureActive = false;
    if (svg.hasPointerCapture(ev.pointerId)) svg.releasePointerCapture(ev.pointerId);
    store.endGroup();
    if (drag.kind !== 'end') return;
    const d = store.get();
    const edge = d.edges.find((e) => e.id === drag.edgeId);
    const node = edge && getNode(d, drag.end === 'from' ? edge.from : edge.to);
    if (!node) { canvas.render(); return; }
    const side = nearestSide(node, canvas.toBoard(ev.clientX, ev.clientY));
    const key = drag.end === 'from' ? 'fromSide' : 'toSide';
    const route = canvas.routeInfo(edge.id);
    if (route && side === (drag.end === 'from' ? route.exitSide : route.entrySide)) { canvas.render(); return; }
    store.update((dd) => {
      const e = dd.edges.find((x) => x.id === drag.edgeId);
      lockSides(e);
      e[key] = side;
      delete e.mid;
    });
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
      btn.className = `btn btn-${value}`;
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
      const { fromId, fromSide } = pending;
      cancel();
      if (target && target !== fromId) finish(fromId, fromSide, target, ev.clientX, ev.clientY);
      return;
    }
    const tool = ev.target.closest?.('.edge-end, .edge-mid');
    if (tool) { startEdgeDrag(ev, tool); return; }
    const handle = ev.target.closest?.('.handle');
    if (!handle) return;
    ev.preventDefault();
    ev.stopPropagation();
    const ghost = svgEl('line', { class: 'ghost-line' });
    overlayLayer.append(ghost);
    pending = {
      fromId: handle.dataset.handle, fromSide: handle.dataset.side, sx: ev.clientX, sy: ev.clientY, moved: false, clickMode: false, ghost,
    };
    store.setSelection({ nodeId: pending.fromId });
    markSource(true);
    svg.classList.add('connecting');
    drawGhost(ev.clientX, ev.clientY);
    svg.setPointerCapture(ev.pointerId);
  }, true);

  svg.addEventListener('pointermove', (ev) => {
    if (edgeDrag) { moveEdgeDrag(ev); return; }
    if (!pending) return;
    if (Math.abs(ev.clientX - pending.sx) + Math.abs(ev.clientY - pending.sy) > 4) pending.moved = true;
    drawGhost(ev.clientX, ev.clientY);
    setDropTarget(nodeAt(ev.clientX, ev.clientY));
  });

  svg.addEventListener('pointerup', (ev) => {
    if (edgeDrag) { endEdgeDrag(ev); return; }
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
    const { fromId, fromSide } = pending;
    cancel();
    if (target && target !== fromId) finish(fromId, fromSide, target, ev.clientX, ev.clientY);
  });

  svg.addEventListener('pointercancel', abortEdgeDrag);
  svg.addEventListener('lostpointercapture', () => { if (edgeDrag) abortEdgeDrag(); });

  document.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape') { cancel(); closeMenu(); }
  });

  // Com uma ligação em andamento, Ctrl+Z só cancela a ligação (não desfaz o passo anterior).
  // Fase de captura: roda antes do atalho de desfazer.
  document.addEventListener('keydown', (ev) => {
    if (!(ev.ctrlKey || ev.metaKey) || ev.key.toLowerCase() !== 'z') return;
    if (!pending && !menu) return;
    if (ev.target.closest?.('textarea, [contenteditable], input:not([type=checkbox]):not([type=radio]):not([type=range])')) return;
    ev.preventDefault();
    ev.stopPropagation();
    cancel();
    closeMenu();
  }, true);

  // O quadro é redesenhado a cada mudança: reaplica o destaque da origem.
  store.subscribe((reason) => {
    // Trocar de aba ou de projeto cancela uma ligação em andamento (os ids se repetem entre abas).
    if (reason === 'tab' || reason === 'replace' || reason === 'history') { cancel(); closeMenu(); }
    if (pending) {
      markSource(true);
      if (!pending.ghost.isConnected) overlayLayer.append(pending.ghost);
    }
    if (store.mode !== 'edit') { cancel(); closeMenu(); }
  });
}
