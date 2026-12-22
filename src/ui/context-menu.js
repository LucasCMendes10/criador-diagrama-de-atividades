import { removeNodes, removeEdge } from '../model/diagram.js';

// Menu do botão direito: elemento, linha ou fundo do quadro.
export function installContextMenu(canvas, store, clipboard) {
  const { svg } = canvas;
  let menu = null;

  function close() {
    menu?.remove();
    menu = null;
  }

  function open(clientX, clientY, items) {
    close();
    menu = document.createElement('div');
    menu.className = 'context-menu';
    menu.setAttribute('role', 'menu');
    for (const item of items) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.setAttribute('role', 'menuitem');
      btn.disabled = Boolean(item.disabled);
      btn.innerHTML = '<span></span><kbd></kbd>';
      btn.querySelector('span').textContent = item.label;
      btn.querySelector('kbd').textContent = item.keys ?? '';
      btn.addEventListener('click', () => { close(); item.run(); });
      menu.append(btn);
    }
    document.body.append(menu);
    const { innerWidth, innerHeight } = window;
    const r = menu.getBoundingClientRect();
    menu.style.left = `${Math.min(clientX, innerWidth - r.width - 4)}px`;
    menu.style.top = `${Math.min(clientY, innerHeight - r.height - 4)}px`;
    menu.querySelector('button:not(:disabled)')?.focus();
  }

  function edgeItems(edgeId) {
    const d = store.get();
    const edge = d.edges.find((e) => e.id === edgeId);
    if (!edge) return [];
    const manual = edge.fromSide || edge.toSide || Number.isFinite(edge.mid);
    const items = [];
    if (edge.label) {
      items.push({
        label: 'Trocar true/false',
        run: () => store.update((dd) => {
          for (const e of dd.edges) {
            if (e.from !== edge.from || !e.label) continue;
            e.label = e.label === 'true' ? 'false' : 'true';
          }
        }),
      });
    }
    items.push({
      label: 'Voltar ao automático',
      disabled: !manual,
      run: () => store.update((dd) => {
        const e = dd.edges.find((x) => x.id === edgeId);
        if (e) { delete e.fromSide; delete e.toSide; delete e.mid; }
      }),
    });
    items.push({
      label: 'Excluir',
      keys: 'Del',
      run: () => { store.update((dd) => removeEdge(dd, edgeId)); store.setSelection({}); },
    });
    return items;
  }

  svg.addEventListener('contextmenu', (ev) => {
    ev.preventDefault();
    if (store.mode !== 'edit') return;
    const nodeG = ev.target.closest('.node');
    const edgeG = ev.target.closest('.edge');
    if (nodeG) {
      const id = nodeG.dataset.id;
      if (!store.selection.nodeIds.includes(id)) store.setSelection({ nodeId: id });
      open(ev.clientX, ev.clientY, [
        { label: 'Copiar', keys: 'Ctrl+C', run: () => clipboard.copy() },
        { label: 'Recortar', keys: 'Ctrl+X', run: () => clipboard.cut() },
        { label: 'Colar', keys: 'Ctrl+V', disabled: !clipboard.hasContent(), run: () => clipboard.paste() },
        {
          label: 'Excluir',
          keys: 'Del',
          run: () => {
            const ids = store.selection.nodeIds;
            store.update((d) => removeNodes(d, ids));
            store.setSelection({});
          },
        },
      ]);
    } else if (edgeG) {
      store.setSelection({ edgeId: edgeG.dataset.edge });
      open(ev.clientX, ev.clientY, edgeItems(edgeG.dataset.edge));
    } else {
      const at = canvas.toBoard(ev.clientX, ev.clientY);
      open(ev.clientX, ev.clientY, [
        { label: 'Colar', keys: 'Ctrl+V', disabled: !clipboard.hasContent(), run: () => clipboard.paste(at) },
        { label: 'Selecionar tudo', keys: 'Ctrl+A', run: () => clipboard.selectAll() },
      ]);
    }
  });

  document.addEventListener('pointerdown', (ev) => { if (menu && !menu.contains(ev.target)) close(); }, true);
  document.addEventListener('keydown', (ev) => { if (ev.key === 'Escape') close(); });
  svg.addEventListener('wheel', close, { passive: true });
  window.addEventListener('blur', close);
  store.subscribe((reason) => {
    if (reason === 'tab' || reason === 'replace' || reason === 'history' || reason === 'mode') close();
  });
}
