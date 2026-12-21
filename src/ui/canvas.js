import { edgeEndpoints, nodeSize } from './geometry.js';
import { getNode, removeNode, removeEdge } from '../model/diagram.js';

const SVG_NS = 'http://www.w3.org/2000/svg';
const GRID = 12;

export function svgEl(tag, attrs = {}, text) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v !== undefined && v !== null) el.setAttribute(k, v);
  }
  if (text !== undefined) el.textContent = text;
  return el;
}

function truncate(text, max) {
  return text.length > max ? `${text.slice(0, max - 1)}…` : text;
}

const VERB_HINT = { receber: 'receber', calcular: 'calcular', exibir: 'exibir' };

// Posição da alça de ligação (lado direito da forma).
export function handlePosition(node) {
  return { x: nodeSize(node).w / 2, y: 0 };
}

function renderNodeShape(node) {
  const g = svgEl('g', {
    class: `node node-${node.type}`,
    'data-id': node.id,
    transform: `translate(${node.x},${node.y})`,
  });
  const title = svgEl('title');
  g.append(title);

  if (node.type === 'start') {
    g.append(svgEl('circle', { class: 'shape', r: 18 }));
    title.textContent = 'Entrada: a bolinha nasce aqui';
  } else if (node.type === 'end') {
    g.append(svgEl('circle', { class: 'shape', r: 18 }), svgEl('circle', { class: 'ring', r: 11 }));
    if (node.name) g.append(svgEl('text', { class: 'end-name', y: 36, 'text-anchor': 'middle' }, truncate(node.name, 22)));
    title.textContent = node.name ? `Saída: ${node.name}` : 'Saída';
  } else if (node.type === 'action') {
    g.append(svgEl('rect', { class: 'shape', x: -80, y: -28, width: 160, height: 56, rx: 8 }));
    const verb = VERB_HINT[node.verb] ?? 'ação';
    const text = (node.text ?? '').trim();
    g.append(svgEl('text', { class: 'verb', x: -70, y: -9 }, verb));
    g.append(svgEl('text', { class: `code${text ? '' : ' placeholder'}`, x: -70, y: 13 },
      text ? truncate(text, 19) : 'escreva a ação'));
    title.textContent = `${verb} ${text}`;
  } else if (node.type === 'decision') {
    g.append(svgEl('polygon', { class: 'shape', points: '0,-40 70,0 0,40 -70,0' }));
    const cond = (node.condition ?? '').trim();
    g.append(svgEl('text', { class: `code${cond ? '' : ' placeholder'}`, y: 5, 'text-anchor': 'middle' },
      cond ? truncate(cond, 14) : 'condição'));
    title.textContent = cond || 'Condição';
  }

  const h = handlePosition(node);
  g.append(svgEl('circle', { class: 'handle', cx: h.x, cy: h.y, r: 7, 'data-handle': node.id }));
  return g;
}

function renderEdgeShape(edge, from, to, showArrows) {
  const p = edgeEndpoints(from, to);
  const g = svgEl('g', { class: `edge${edge.label ? ` label-${edge.label}` : ''}`, 'data-edge': edge.id });
  g.append(svgEl('line', { class: 'hit', x1: p.x1, y1: p.y1, x2: p.x2, y2: p.y2 }));
  g.append(svgEl('line', {
    class: 'line', x1: p.x1, y1: p.y1, x2: p.x2, y2: p.y2,
    'marker-end': showArrows ? 'url(#arrow)' : null,
  }));
  if (edge.label) {
    const mx = (p.x1 + p.x2) / 2;
    const my = (p.y1 + p.y2) / 2;
    const w = edge.label.length * 8 + 12;
    g.append(svgEl('rect', { class: 'label-bg', x: mx - w / 2, y: my - 10, width: w, height: 20, rx: 10 }));
    g.append(svgEl('text', { class: 'label', x: mx, y: my + 4, 'text-anchor': 'middle' }, edge.label));
  }
  return g;
}

export function createCanvas(svg, store) {
  svg.innerHTML = '';
  const defs = svgEl('defs');
  const marker = svgEl('marker', {
    id: 'arrow', viewBox: '0 0 10 10', refX: 9, refY: 5,
    markerWidth: 8, markerHeight: 8, orient: 'auto-start-reverse',
  });
  marker.append(svgEl('path', { class: 'arrowhead', d: 'M0,0 L10,5 L0,10 z' }));
  defs.append(marker);
  const viewport = svgEl('g', { class: 'viewport' });
  const edgeLayer = svgEl('g', { class: 'edges' });
  const nodeLayer = svgEl('g', { class: 'nodes' });
  const overlayLayer = svgEl('g', { class: 'overlay' });
  const ballLayer = svgEl('g', { class: 'balls' });
  viewport.append(edgeLayer, nodeLayer, overlayLayer, ballLayer);
  svg.append(defs, viewport);

  const view = { x: 0, y: 0, scale: 1 };
  const highlights = new Map();

  function applyView() {
    viewport.setAttribute('transform', `translate(${view.x},${view.y}) scale(${view.scale})`);
  }

  function render() {
    const d = store.get();
    edgeLayer.replaceChildren();
    nodeLayer.replaceChildren();
    for (const edge of d.edges) {
      const from = getNode(d, edge.from);
      const to = getNode(d, edge.to);
      if (!from || !to) continue;
      const g = renderEdgeShape(edge, from, to, d.settings.showArrows);
      if (store.selection.edgeId === edge.id) g.classList.add('selected');
      edgeLayer.append(g);
    }
    const severityByNode = new Map();
    for (const issue of store.issues) {
      if (!issue.nodeId) continue;
      if (issue.severity === 'error' || !severityByNode.has(issue.nodeId)) severityByNode.set(issue.nodeId, issue.severity);
    }
    for (const node of d.nodes) {
      const g = renderNodeShape(node);
      if (store.selection.nodeId === node.id) g.classList.add('selected');
      if (store.mode === 'edit' && severityByNode.has(node.id)) g.classList.add(`issue-${severityByNode.get(node.id)}`);
      const hl = highlights.get(node.id);
      if (hl) g.classList.add(hl);
      nodeLayer.append(g);
    }
    svg.classList.toggle('running', store.mode === 'run');
  }

  function nodeElement(id) {
    return nodeLayer.querySelector(`[data-id="${CSS.escape(id)}"]`);
  }

  // kind: 'active' | 'error' | 'issue-error' | null
  function highlight(nodeId, kind) {
    if (kind) highlights.set(nodeId, kind);
    else highlights.delete(nodeId);
    const el = nodeElement(nodeId);
    if (!el) return;
    el.classList.remove('active', 'issue-error', 'issue-warning');
    if (kind) el.classList.add(kind);
  }

  function clearHighlights() {
    for (const id of [...highlights.keys()]) highlight(id, null);
  }

  function toBoard(clientX, clientY) {
    const rect = svg.getBoundingClientRect();
    return {
      x: (clientX - rect.left - view.x) / view.scale,
      y: (clientY - rect.top - view.y) / view.scale,
    };
  }

  function toScreen(x, y) {
    const rect = svg.getBoundingClientRect();
    return { x: x * view.scale + view.x + rect.left, y: y * view.scale + view.y + rect.top };
  }

  function centerOfView() {
    const rect = svg.getBoundingClientRect();
    return toBoard(rect.left + rect.width / 2, rect.top + rect.height / 2);
  }

  // Interação: mover nós, selecionar, arrastar o quadro, apagar.
  let drag = null;

  svg.addEventListener('pointerdown', (ev) => {
    if (ev.button !== 0 || ev.defaultPrevented) return;
    const nodeG = ev.target.closest('.node');
    const edgeG = ev.target.closest('.edge');
    svg.focus({ preventScroll: true });
    if (nodeG) {
      const node = getNode(store.get(), nodeG.dataset.id);
      store.setSelection({ nodeId: node.id });
      if (store.mode !== 'edit') return;
      const p = toBoard(ev.clientX, ev.clientY);
      drag = { kind: 'node', id: node.id, dx: p.x - node.x, dy: p.y - node.y, moved: false };
    } else if (edgeG) {
      store.setSelection({ edgeId: edgeG.dataset.edge });
      return;
    } else {
      drag = { kind: 'pan', sx: ev.clientX, sy: ev.clientY, vx: view.x, vy: view.y, moved: false };
      svg.classList.add('panning');
    }
    svg.setPointerCapture(ev.pointerId);
  });

  svg.addEventListener('pointermove', (ev) => {
    if (!drag) return;
    if (drag.kind === 'node') {
      const p = toBoard(ev.clientX, ev.clientY);
      const x = Math.round((p.x - drag.dx) / GRID) * GRID;
      const y = Math.round((p.y - drag.dy) / GRID) * GRID;
      const node = getNode(store.get(), drag.id);
      if (node && (node.x !== x || node.y !== y)) {
        drag.moved = true;
        store.update(() => { node.x = x; node.y = y; });
      }
    } else {
      const dx = ev.clientX - drag.sx;
      const dy = ev.clientY - drag.sy;
      if (Math.abs(dx) + Math.abs(dy) > 3) drag.moved = true;
      view.x = drag.vx + dx;
      view.y = drag.vy + dy;
      applyView();
    }
  });

  function endDrag(ev) {
    if (!drag) return;
    if (drag.kind === 'pan' && !drag.moved) store.setSelection({});
    drag = null;
    svg.classList.remove('panning');
    if (svg.hasPointerCapture(ev.pointerId)) svg.releasePointerCapture(ev.pointerId);
  }
  svg.addEventListener('pointerup', endDrag);
  svg.addEventListener('pointercancel', endDrag);

  svg.addEventListener('wheel', (ev) => {
    ev.preventDefault();
    const rect = svg.getBoundingClientRect();
    const mx = ev.clientX - rect.left;
    const my = ev.clientY - rect.top;
    const next = Math.min(2, Math.max(0.4, view.scale * (ev.deltaY < 0 ? 1.1 : 1 / 1.1)));
    view.x = mx - ((mx - view.x) * next) / view.scale;
    view.y = my - ((my - view.y) * next) / view.scale;
    view.scale = next;
    applyView();
  }, { passive: false });

  document.addEventListener('keydown', (ev) => {
    if (ev.key !== 'Delete' && ev.key !== 'Backspace') return;
    if (ev.target.closest?.('input, textarea, select, [contenteditable]')) return;
    if (store.mode !== 'edit') return;
    const { nodeId, edgeId } = store.selection;
    if (nodeId) {
      ev.preventDefault();
      store.update((d) => removeNode(d, nodeId));
      store.setSelection({});
    } else if (edgeId) {
      ev.preventDefault();
      store.update((d) => removeEdge(d, edgeId));
      store.setSelection({});
    }
  });

  // SVG isolado (para PNG): conteúdo enquadrado, fundo da lousa e o CSS da página.
  function toSvgString({ theme = 'board' } = {}) {
    const d = store.get();
    const pad = 40;
    let minX = Infinity; let minY = Infinity; let maxX = -Infinity; let maxY = -Infinity;
    for (const n of d.nodes) {
      const { w, h } = nodeSize(n);
      minX = Math.min(minX, n.x - w / 2); maxX = Math.max(maxX, n.x + w / 2);
      minY = Math.min(minY, n.y - h / 2); maxY = Math.max(maxY, n.y + h / 2 + (n.type === 'end' && n.name ? 24 : 0));
    }
    if (!Number.isFinite(minX)) { minX = 0; minY = 0; maxX = 200; maxY = 100; }
    const width = maxX - minX + pad * 2;
    const height = maxY - minY + pad * 2;
    const clone = svg.cloneNode(true);
    clone.setAttribute('xmlns', SVG_NS);
    clone.setAttribute('viewBox', `${minX - pad} ${minY - pad} ${width} ${height}`);
    clone.setAttribute('width', width);
    clone.setAttribute('height', height);
    clone.querySelector('.viewport').removeAttribute('transform');
    clone.querySelectorAll('.handle, .balls > *, .overlay > *, title').forEach((el) => el.remove());
    clone.querySelectorAll('.selected, .active').forEach((el) => el.classList.remove('selected', 'active'));
    const style = svgEl('style', {}, document.querySelector('style').textContent);
    const bg = svgEl('rect', {
      x: minX - pad, y: minY - pad, width, height,
      fill: theme === 'paper' ? '#ffffff' : getComputedStyle(svg).backgroundColor,
    });
    // Sem a classe .board (tamanho 100% e grade de fundo) e sem id duplicado.
    clone.setAttribute('class', theme === 'paper' ? 'paper' : 'export');
    clone.removeAttribute('id');
    clone.insertBefore(style, clone.firstChild);
    clone.insertBefore(bg, clone.querySelector('.viewport'));
    return { svg: new XMLSerializer().serializeToString(clone), width, height };
  }

  store.subscribe(() => render());
  applyView();
  render();

  return {
    svg, ballLayer, overlayLayer, render, highlight, clearHighlights, nodeElement,
    toBoard, toScreen, centerOfView, toSvgString,
  };
}
