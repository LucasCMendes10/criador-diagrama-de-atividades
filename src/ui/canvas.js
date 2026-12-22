import { nodeSize, nodePort, computeRoutes } from './geometry.js';
import { getNode, removeNodes, removeEdge } from '../model/diagram.js';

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
    title.textContent = 'Saída: todos os caminhos terminam aqui';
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

  // Alças nos quatro lados: a linha sai do lado de onde for puxada.
  for (const side of ['top', 'right', 'bottom', 'left']) {
    const p = nodePort({ ...node, x: 0, y: 0 }, side);
    g.append(svgEl('circle', { class: 'handle', cx: p.x, cy: p.y, r: 7, 'data-handle': node.id, 'data-side': side }));
  }
  return g;
}

function renderEdgeShape(edge, route, showArrows) {
  const points = route.points.map((p) => `${p.x},${p.y}`).join(' ');
  const g = svgEl('g', { class: `edge${edge.label ? ` label-${edge.label}` : ''}`, 'data-edge': edge.id });
  g.append(svgEl('polyline', { class: 'hit', points }));
  g.append(svgEl('polyline', { class: 'line', points, 'marker-end': showArrows ? 'url(#arrow)' : null }));
  if (edge.label) {
    const { x, y } = route.labelAt;
    const w = edge.label.length * 8 + 12;
    g.append(svgEl('rect', { class: 'label-bg', x: x - w / 2, y: y - 10, width: w, height: 20, rx: 10 }));
    g.append(svgEl('text', { class: 'label', x, y: y + 4, 'text-anchor': 'middle' }, edge.label));
  }
  return g;
}

function arrowDefs() {
  const defs = svgEl('defs');
  const marker = svgEl('marker', {
    id: 'arrow', viewBox: '0 0 10 10', refX: 9, refY: 5,
    markerWidth: 8, markerHeight: 8, orient: 'auto',
  });
  marker.append(svgEl('path', { class: 'arrowhead', d: 'M0,0 L10,5 L0,10 z' }));
  defs.append(marker);
  return defs;
}

// Lista de fontes que visualizadores de imagem entendem: sem aspas e sem nomes que só
// navegadores conhecem (system-ui, ui-monospace…).
function portableFontFamily(value) {
  const browserOnly = ['system-ui', 'ui-monospace', 'ui-sans-serif', '-apple-system', 'blinkmacsystemfont'];
  return value.split(',')
    .map((f) => f.trim().replace(/^["']|["']$/g, ''))
    .filter((f) => f && !browserOnly.includes(f.toLowerCase()))
    .join(', ');
}

export function createCanvas(svg, store) {
  svg.innerHTML = '';
  const defs = arrowDefs();
  const viewport = svgEl('g', { class: 'viewport' });
  const edgeLayer = svgEl('g', { class: 'edges' });
  const nodeLayer = svgEl('g', { class: 'nodes' });
  const overlayLayer = svgEl('g', { class: 'overlay' });
  const toolsLayer = svgEl('g', { class: 'edge-tools' });
  const ballLayer = svgEl('g', { class: 'balls' });
  viewport.append(edgeLayer, nodeLayer, toolsLayer, overlayLayer, ballLayer);
  svg.append(defs, viewport);

  const views = new Map(); // vista (deslocamento e zoom) de cada aba
  const viewFor = (tabId) => {
    if (!views.has(tabId)) views.set(tabId, { x: 0, y: 0, scale: 1 });
    return views.get(tabId);
  };
  let view = viewFor(store.project.activeTabId);
  let lastRoutes = new Map();
  const highlights = new Map();

  function applyView() {
    viewport.setAttribute('transform', `translate(${view.x},${view.y}) scale(${view.scale})`);
  }

  function render() {
    const d = store.get();
    edgeLayer.replaceChildren();
    nodeLayer.replaceChildren();
    lastRoutes = computeRoutes(d);
    for (const edge of d.edges) {
      const route = lastRoutes.get(edge.id);
      if (!route) continue;
      const g = renderEdgeShape(edge, route, store.settings.showArrows);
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
      if (store.selection.nodeIds.includes(node.id)) g.classList.add('selected');
      if (store.mode === 'edit' && severityByNode.has(node.id)) g.classList.add(`issue-${severityByNode.get(node.id)}`);
      const hl = highlights.get(node.id);
      if (hl) g.classList.add(hl);
      nodeLayer.append(g);
    }
    renderEdgeTools();
    svg.classList.toggle('running', store.mode === 'run');
  }

  // Linha selecionada: marcadores nas pontas (trocar o lado) e alça no trecho do meio.
  function renderEdgeTools() {
    toolsLayer.replaceChildren();
    const { edgeId } = store.selection;
    const route = edgeId ? lastRoutes.get(edgeId) : null;
    if (!route || store.mode !== 'edit') return;
    const first = route.points[0];
    const last = route.points[route.points.length - 1];
    toolsLayer.append(
      svgEl('circle', { class: 'edge-end', cx: first.x, cy: first.y, r: 7, 'data-edge-end': 'from', 'data-edge': edgeId }),
      svgEl('circle', { class: 'edge-end', cx: last.x, cy: last.y, r: 7, 'data-edge-end': 'to', 'data-edge': edgeId }),
    );
    if (route.middle) {
      const { a, b, axis } = route.middle;
      toolsLayer.append(svgEl('rect', {
        class: `edge-mid axis-${axis}`, x: (a.x + b.x) / 2 - 7, y: (a.y + b.y) / 2 - 7, width: 14, height: 14, rx: 3,
        'data-edge-mid': edgeId, 'data-axis': axis,
      }));
    }
  }

  function routeInfo(edgeId) {
    return lastRoutes.get(edgeId) ?? null;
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
      store.gestureActive = true;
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
        store.update(() => { node.x = x; node.y = y; }, { group: `move:${node.id}`, gesture: true });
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
    if (drag.kind === 'node') { store.endGroup(); store.gestureActive = false; }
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
    if (ev.key !== 'Delete') return; // Backspace não apaga: é fácil apertar sem querer
    if (ev.target.closest?.('input, textarea, select, [contenteditable]')) return;
    if (store.mode !== 'edit') return;
    const { nodeIds, edgeId } = store.selection;
    if (nodeIds.length) {
      ev.preventDefault();
      store.update((d) => removeNodes(d, nodeIds));
      store.setSelection({});
    } else if (edgeId) {
      ev.preventDefault();
      store.update((d) => removeEdge(d, edgeId));
      store.setSelection({});
    }
  });

  function routeOf(edgeId) {
    return lastRoutes.get(edgeId)?.points ?? null;
  }

  // SVG avulso de uma aba qualquer (para PNG/SVG), montado a partir dos dados.
  // As cores, linhas e fontes são gravadas em cada forma (sem CSS nem variáveis), para o
  // arquivo ficar igual à tela em qualquer visualizador de imagem.
  function renderTabSvg(tab, settings) {
    const routes = computeRoutes(tab);
    const pad = 40;
    let minX = Infinity; let minY = Infinity; let maxX = -Infinity; let maxY = -Infinity;
    const include = (x, y) => {
      minX = Math.min(minX, x); maxX = Math.max(maxX, x);
      minY = Math.min(minY, y); maxY = Math.max(maxY, y);
    };
    for (const n of tab.nodes) {
      const { w, h } = nodeSize(n);
      include(n.x - w / 2, n.y - h / 2);
      include(n.x + w / 2, n.y + h / 2);
    }
    for (const r of routes.values()) for (const p of r.points) include(p.x, p.y);
    if (!Number.isFinite(minX)) { minX = 0; minY = 0; maxX = 200; maxY = 100; }
    const width = maxX - minX + pad * 2;
    const height = maxY - minY + pad * 2;
    const root = svgEl('svg', {
      xmlns: SVG_NS, viewBox: `${minX - pad} ${minY - pad} ${width} ${height}`, width, height, class: 'export',
    });
    root.append(arrowDefs());
    root.append(svgEl('rect', {
      x: minX - pad, y: minY - pad, width, height, fill: getComputedStyle(svg).backgroundColor,
    }));
    for (const edge of tab.edges) {
      const route = routes.get(edge.id);
      if (!route) continue;
      const g = renderEdgeShape(edge, route, settings.showArrows);
      g.querySelectorAll('.hit').forEach((el) => el.remove());
      root.append(g);
    }
    for (const node of tab.nodes) {
      const g = renderNodeShape(node);
      g.querySelectorAll('.handle, .handle-hit, title').forEach((el) => el.remove());
      root.append(g);
    }

    // Monta fora da tela para o navegador calcular os estilos, grava-os e tira as classes.
    const holder = document.createElement('div');
    holder.style.cssText = 'position:absolute;left:-100000px;top:0;width:0;height:0;overflow:hidden';
    holder.append(root);
    document.body.append(holder);
    const shapeProps = ['fill', 'stroke', 'stroke-width', 'stroke-dasharray', 'opacity'];
    const textProps = ['font-family', 'font-size', 'font-weight', 'font-style'];
    for (const el of root.querySelectorAll('rect, circle, polygon, polyline, path, text')) {
      const cs = getComputedStyle(el);
      for (const prop of shapeProps) {
        const value = cs.getPropertyValue(prop);
        if (!value || value === 'normal') continue;
        // Transparente vira "none": visualizadores antigos desenham rgba(…, 0) como preto.
        const transparent = value === 'transparent' || /^rgba\(.*,\s*0\)$/.test(value);
        el.setAttribute(prop, transparent && (prop === 'fill' || prop === 'stroke') ? 'none' : value);
      }
      if (el.tagName === 'text') {
        for (const prop of textProps) el.setAttribute(prop, cs.getPropertyValue(prop));
        el.setAttribute('font-family', portableFontFamily(cs.getPropertyValue('font-family')));
      }
      if (el.tagName === 'polyline') el.setAttribute('fill', 'none');
    }
    holder.remove();
    root.querySelectorAll('[class]').forEach((el) => el.removeAttribute('class'));
    root.removeAttribute('class');
    return { svg: new XMLSerializer().serializeToString(root), width, height };
  }

  store.subscribe((reason) => {
    if (reason === 'replace') views.clear();
    if (reason === 'project' || reason === 'history') {
      for (const id of views.keys()) if (!store.project.tabs.some((t) => t.id === id)) views.delete(id);
    }
    if (reason === 'tab' || reason === 'replace' || reason === 'history') {
      highlights.clear();
      view = viewFor(store.project.activeTabId);
      applyView();
    }
    render();
  });
  applyView();
  render();

  return {
    svg, ballLayer, overlayLayer, render, highlight, clearHighlights, nodeElement,
    toBoard, toScreen, centerOfView, renderTabSvg, routeOf, routeInfo,
  };
}
