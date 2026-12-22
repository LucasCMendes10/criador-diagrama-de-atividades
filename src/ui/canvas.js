import { nodeSize, nodePort, computeRoutes, resizeNode } from './geometry.js';
import { nodesInRect } from './selection.js';
import { isTextEntry } from './clipboard.js';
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

// Quebra o texto em linhas de até maxChars, no máximo maxLines (a última termina com … se sobrar).
function wrapText(text, maxChars, maxLines) {
  const lines = [];
  let rest = text;
  while (rest && lines.length < maxLines) {
    if (rest.length <= maxChars) { lines.push(rest); rest = ''; break; }
    let cut = rest.lastIndexOf(' ', maxChars);
    if (cut <= 0) cut = maxChars;
    lines.push(rest.slice(0, cut).trimEnd());
    rest = rest.slice(cut).trimStart();
  }
  if (rest) lines[lines.length - 1] = truncate(`${lines[lines.length - 1]} ${rest}`, maxChars);
  return lines;
}

function renderNodeShape(node) {
  const g = svgEl('g', {
    class: `node node-${node.type}`,
    'data-id': node.id,
    transform: `translate(${node.x},${node.y})`,
  });
  const title = svgEl('title');
  g.append(title);
  const { w, h } = nodeSize(node);

  if (node.type === 'start') {
    g.append(svgEl('circle', { class: 'shape', r: w / 2 }));
    title.textContent = 'Entrada: a bolinha nasce aqui';
  } else if (node.type === 'end') {
    g.append(svgEl('circle', { class: 'shape', r: w / 2 }), svgEl('circle', { class: 'ring', r: (w / 2) * (11 / 18) }));
    title.textContent = 'Saída: todos os caminhos terminam aqui';
  } else if (node.type === 'action') {
    g.append(svgEl('rect', { class: 'shape', x: -w / 2, y: -h / 2, width: w, height: h, rx: 8 }));
    const verb = VERB_HINT[node.verb] ?? 'ação';
    const text = (node.text ?? '').trim();
    g.append(svgEl('text', { class: 'verb', x: -w / 2 + 10, y: -h / 2 + 20 }, verb));
    const maxChars = Math.max(4, Math.floor((w - 20) / 9.6));
    const maxLines = Math.max(1, Math.floor((h - 44) / 20));
    const lines = text ? wrapText(text, maxChars, maxLines) : ['escreva a ação'];
    lines.forEach((line, i) => {
      g.append(svgEl('text', { class: `code${text ? '' : ' placeholder'}`, x: -w / 2 + 10, y: -h / 2 + 46 + i * 20 }, line));
    });
    title.textContent = `${verb} ${text}`;
  } else if (node.type === 'decision') {
    g.append(svgEl('polygon', { class: 'shape', points: `0,${-h / 2} ${w / 2},0 0,${h / 2} ${-w / 2},0` }));
    const cond = (node.condition ?? '').trim();
    const maxChars = Math.max(4, Math.floor((w - 36) / 9.6));
    g.append(svgEl('text', { class: `code${cond ? '' : ' placeholder'}`, y: 6, 'text-anchor': 'middle' },
      cond ? truncate(cond, maxChars) : 'condição'));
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
    const w = edge.label.length * 9 + 16;
    g.append(svgEl('rect', { class: 'label-bg', x: x - w / 2, y: y - 12, width: w, height: 24, rx: 12 }));
    g.append(svgEl('text', { class: 'label', x, y: y + 5, 'text-anchor': 'middle' }, edge.label));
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
    const resizable = store.selectedNodeId && store.mode === 'edit' && getNode(store.get(), store.selectedNodeId);
    if (resizable) {
      // Alças de tamanho nos cantos (as de ligação ficam no meio dos lados).
      const { w, h } = nodeSize(resizable);
      for (const corner of ['nw', 'ne', 'sw', 'se']) {
        const cx = resizable.x + (corner.includes('w') ? -w / 2 : w / 2);
        const cy = resizable.y + (corner.includes('n') ? -h / 2 : h / 2);
        toolsLayer.append(svgEl('rect', {
          class: `resize-handle corner-${corner}`, x: cx - 5, y: cy - 5, width: 10, height: 10,
          'data-resize': resizable.id, 'data-corner': corner,
        }));
      }
    }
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

  // Interação: selecionar (clique, Ctrl+clique, retângulo), mover em grupo, mudar tamanho,
  // mover o quadro (espaço + arrastar ou botão do meio), apagar.
  let drag = null;
  let spaceDown = false;
  const api = { onNodeOpen: null }; // clique duplo num elemento
  const DOUBLE_CLICK_MS = 400;
  let lastClick = null;
  const typing = (el) => el?.closest?.('input, textarea, select, [contenteditable]');

  // Espaço vale para mover o quadro quando o mouse está sobre ele (fora de campos de texto);
  // aí a tecla não aciona o botão ou a caixa de marcar que estiver com o foco.
  let pointerOverBoard = false;
  svg.addEventListener('pointerenter', () => { pointerOverBoard = true; });
  svg.addEventListener('pointerleave', () => { pointerOverBoard = false; });
  const spaceForBoard = (ev) => !isTextEntry(ev.target)
    && (pointerOverBoard || ev.target === svg || ev.target === document.body);

  document.addEventListener('keydown', (ev) => {
    if (ev.key !== ' ' || !spaceForBoard(ev)) return;
    ev.preventDefault();
    spaceDown = true;
    svg.classList.add('pan-ready');
  });
  document.addEventListener('keyup', (ev) => {
    if (ev.key !== ' ') return;
    if (spaceDown) ev.preventDefault();
    spaceDown = false;
    svg.classList.remove('pan-ready');
    if (drag?.kind === 'pan' && drag.viaSpace) {
      // Soltou o espaço no meio do arraste: o quadro para de andar.
      if (svg.hasPointerCapture(drag.pointerId)) svg.releasePointerCapture(drag.pointerId);
      drag = null;
      svg.classList.remove('panning');
    }
  });
  window.addEventListener('blur', () => { spaceDown = false; svg.classList.remove('pan-ready'); });
  // Botão do meio: sem a rolagem automática do navegador.
  svg.addEventListener('mousedown', (ev) => { if (ev.button === 1) ev.preventDefault(); });

  function startPan(ev) {
    drag = {
      kind: 'pan', sx: ev.clientX, sy: ev.clientY, vx: view.x, vy: view.y, moved: false,
      viaSpace: ev.button === 0, pointerId: ev.pointerId,
    };
    svg.classList.add('panning');
    svg.setPointerCapture(ev.pointerId);
  }

  svg.addEventListener('pointerdown', (ev) => {
    if (ev.defaultPrevented) return;
    svg.focus({ preventScroll: true });
    if (ev.button === 1 || (ev.button === 0 && spaceDown)) { ev.preventDefault(); startPan(ev); return; }
    if (ev.button !== 0) return;
    const multi = ev.ctrlKey || ev.metaKey;
    const resizeEl = ev.target.closest('.resize-handle');
    const nodeG = ev.target.closest('.node');
    const edgeG = ev.target.closest('.edge');
    if (resizeEl && store.mode === 'edit') {
      drag = { kind: 'resize', id: resizeEl.dataset.resize, corner: resizeEl.dataset.corner };
      store.gestureActive = true;
    } else if (nodeG) {
      const id = nodeG.dataset.id;
      const { nodeIds } = store.selection;
      if (multi) {
        store.setSelection({ nodeIds: nodeIds.includes(id) ? nodeIds.filter((x) => x !== id) : [...nodeIds, id] });
        return;
      }
      if (!nodeIds.includes(id)) store.setSelection({ nodeId: id });
      if (store.mode !== 'edit') return;
      const d = store.get();
      const ids = store.selection.nodeIds;
      const anchor = getNode(d, id);
      const p = toBoard(ev.clientX, ev.clientY);
      drag = {
        kind: 'nodes', id, ids, dx: p.x - anchor.x, dy: p.y - anchor.y, moved: false,
        origin: new Map(ids.map((nid) => { const n = getNode(d, nid); return [nid, { x: n.x, y: n.y }]; })),
      };
      store.gestureActive = true;
    } else if (edgeG) {
      store.setSelection({ edgeId: edgeG.dataset.edge });
      return;
    } else {
      const p = toBoard(ev.clientX, ev.clientY);
      const box = svgEl('rect', { class: 'marquee', x: p.x, y: p.y, width: 0, height: 0 });
      overlayLayer.append(box);
      drag = { kind: 'marquee', p0: p, box, multi, moved: false, sx: ev.clientX, sy: ev.clientY };
    }
    svg.setPointerCapture(ev.pointerId);
  });

  svg.addEventListener('pointermove', (ev) => {
    if (!drag) return;
    if (drag.kind === 'nodes') {
      const p = toBoard(ev.clientX, ev.clientY);
      const start = drag.origin.get(drag.id);
      const ddx = Math.round((p.x - drag.dx) / GRID) * GRID - start.x;
      const ddy = Math.round((p.y - drag.dy) / GRID) * GRID - start.y;
      const anchor = getNode(store.get(), drag.id);
      if (!anchor || (anchor.x === start.x + ddx && anchor.y === start.y + ddy)) return;
      drag.moved = true;
      store.update((d) => {
        for (const [nid, o] of drag.origin) {
          const n = getNode(d, nid);
          if (n) { n.x = o.x + ddx; n.y = o.y + ddy; }
        }
      }, { group: `move:${[...drag.ids].sort().join(',')}`, gesture: true });
    } else if (drag.kind === 'resize') {
      const node = getNode(store.get(), drag.id);
      if (!node) return;
      const next = resizeNode(node, drag.corner, toBoard(ev.clientX, ev.clientY));
      if (next.w === nodeSize(node).w && next.h === nodeSize(node).h) return;
      store.update((d) => Object.assign(getNode(d, drag.id), next), { group: `resize:${drag.id}`, gesture: true });
    } else if (drag.kind === 'marquee') {
      if (Math.abs(ev.clientX - drag.sx) + Math.abs(ev.clientY - drag.sy) > 3) drag.moved = true;
      const p = toBoard(ev.clientX, ev.clientY);
      drag.p1 = p;
      drag.box.setAttribute('x', Math.min(p.x, drag.p0.x));
      drag.box.setAttribute('y', Math.min(p.y, drag.p0.y));
      drag.box.setAttribute('width', Math.abs(p.x - drag.p0.x));
      drag.box.setAttribute('height', Math.abs(p.y - drag.p0.y));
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
    const done = drag;
    drag = null;
    if (done.kind === 'nodes' || done.kind === 'resize') { store.endGroup(); store.gestureActive = false; }
    if (done.kind === 'nodes' && !done.moved && ev.type === 'pointerup') {
      store.setSelection({ nodeId: done.id });
      // Clique duplo (dois cliques no mesmo elemento, sem arrastar) abre a janela de edição.
      // O quadro é redesenhado a cada clique, então o "dblclick" do navegador não chega.
      const now = ev.timeStamp;
      const again = lastClick && lastClick.id === done.id && now - lastClick.at < DOUBLE_CLICK_MS
        && Math.abs(ev.clientX - lastClick.x) + Math.abs(ev.clientY - lastClick.y) < 8;
      lastClick = again ? null : { id: done.id, at: now, x: ev.clientX, y: ev.clientY };
      if (again) api.onNodeOpen?.(done.id);
    } else if (ev.type === 'pointerup') {
      lastClick = null;
    }
    if (done.kind === 'marquee') {
      done.box.remove();
      if (done.moved && done.p1) {
        const r = { x1: done.p0.x, y1: done.p0.y, x2: done.p1.x, y2: done.p1.y };
        const hit = nodesInRect(store.get().nodes, r);
        store.setSelection({ nodeIds: done.multi ? [...store.selection.nodeIds, ...hit] : hit });
      } else if (!done.multi) {
        store.setSelection({});
      }
    }
    svg.classList.remove('panning');
    if (svg.hasPointerCapture(ev.pointerId)) svg.releasePointerCapture(ev.pointerId);
  }
  svg.addEventListener('pointerup', endDrag);
  svg.addEventListener('pointercancel', endDrag);

  document.addEventListener('keydown', (ev) => {
    if (ev.key !== 'Escape' || typing(ev.target) || document.querySelector('dialog[open]')) return;
    if (store.selection.nodeIds.length || store.selection.edgeId) store.setSelection({});
  });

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
    if (document.querySelector('dialog[open]')) return;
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

  return Object.assign(api, {
    svg, ballLayer, overlayLayer, render, highlight, clearHighlights, nodeElement,
    toBoard, toScreen, centerOfView, renderTabSvg, routeOf, routeInfo,
  });
}
