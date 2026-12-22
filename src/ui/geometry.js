import { clampSize } from '../model/diagram.js';
// Tamanhos das formas e pontos de ligação das linhas (x, y dos nós são o centro).

export function nodeSize(node) {
  return clampSize(node.type, node.w, node.h);
}

const SIZE_GRID = 12;

// Novo tamanho e centro ao puxar um canto ('nw'|'ne'|'sw'|'se') até `point`: o canto oposto
// fica parado; largura e altura em múltiplos de 12, dentro dos limites do tipo.
export function resizeNode(node, corner, point) {
  const { w, h } = nodeSize(node);
  const fx = corner.includes('w') ? node.x + w / 2 : node.x - w / 2; // canto parado
  const fy = corner.includes('n') ? node.y + h / 2 : node.y - h / 2;
  const snap = (v) => Math.round(v / SIZE_GRID) * SIZE_GRID;
  const size = clampSize(node.type, snap(Math.abs(point.x - fx)), snap(Math.abs(point.y - fy)));
  const sx = corner.includes('w') ? -1 : 1;
  const sy = corner.includes('n') ? -1 : 1;
  return { x: fx + (sx * size.w) / 2, y: fy + (sy * size.h) / 2, w: size.w, h: size.h };
}

// ---- Rotas em ângulo reto (cotovelos automáticos simples) ----

const ROUTE_MARGIN = 40;
const isVertical = (side) => side === 'top' || side === 'bottom';

// Ponto de ligação: meio do lado (retângulo), ponta (losango) ou ponto cardeal (círculo).
export function nodePort(node, side) {
  const { w, h } = nodeSize(node);
  switch (side) {
    case 'top': return { x: node.x, y: node.y - h / 2 };
    case 'bottom': return { x: node.x, y: node.y + h / 2 };
    case 'left': return { x: node.x - w / 2, y: node.y };
    default: return { x: node.x + w / 2, y: node.y };
  }
}

// Lados padrão: destino abaixo → baixo/cima; ao lado → laterais; acima → volta pela esquerda.
function defaultSides(from, to) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (Math.abs(dy) >= Math.abs(dx)) {
    if (dy < 0) return { exitSide: 'left', entrySide: 'left' };
    return { exitSide: 'bottom', entrySide: 'top' };
  }
  return dx > 0 ? { exitSide: 'right', entrySide: 'left' } : { exitSide: 'left', entrySide: 'right' };
}

function dedupe(points) {
  return points.filter((p, i) => i === 0 || p.x !== points[i - 1].x || p.y !== points[i - 1].y);
}

const clamp = (v, a, b) => Math.min(Math.max(v, Math.min(a, b)), Math.max(a, b));
const SIDES = ['top', 'right', 'bottom', 'left'];

// Lado cujo ponto de ligação fica mais perto do ponto dado.
export function nearestSide(node, point) {
  let best = SIDES[0];
  let bestDist = Infinity;
  for (const side of SIDES) {
    const p = nodePort(node, side);
    const dist = Math.hypot(p.x - point.x, p.y - point.y);
    if (dist < bestDist) { best = side; bestDist = dist; }
  }
  return best;
}

// Lado de chegada escolhido ao soltar uma linha: só quando o ponto está fora do elemento
// ou a até `tolerance` px da borda; soltar no meio do elemento deixa a chegada automática (null).
export function dropSide(node, point, tolerance = 16) {
  const { w, h } = nodeSize(node);
  const dx = point.x - node.x;
  const dy = point.y - node.y;
  let gap; // distância até a borda (positiva = dentro)
  if (node.type === 'start' || node.type === 'end') {
    gap = w / 2 - Math.hypot(dx, dy);
  } else if (node.type === 'decision') {
    gap = (1 - (Math.abs(dx) / (w / 2) + Math.abs(dy) / (h / 2))) * Math.min(w, h) / 2;
  } else {
    gap = Math.min(w / 2 - Math.abs(dx), h / 2 - Math.abs(dy));
  }
  if (gap > tolerance) return null;
  if (node.type === 'action' && gap >= 0) {
    if (w / 2 - Math.abs(dx) < h / 2 - Math.abs(dy)) return dx > 0 ? 'right' : 'left';
    return dy > 0 ? 'bottom' : 'top';
  }
  return nearestSide(node, point);
}

// Rota em ângulo reto entre dois elementos. opts: exitSide, entrySide (lados escolhidos)
// e mid (posição do trecho do meio, quando a forma tem um). middle = trecho arrastável:
// { axis: 'x' (anda para os lados) | 'y' (anda para cima/baixo), a, b } ou null.
export function routeEdge(from, to, opts = {}) {
  const sides = defaultSides(from, to);
  const exitSide = opts.exitSide ?? sides.exitSide;
  const entrySide = opts.entrySide ?? sides.entrySide;
  const mid = Number.isFinite(opts.mid) ? opts.mid : null;
  const s = nodePort(from, exitSide);
  const e = nodePort(to, entrySide);
  const fs = nodeSize(from);
  const ts = nodeSize(to);
  let points;
  let middle = null;

  if (exitSide === 'bottom' && !isVertical(entrySide) && e.y < s.y) {
    // Volta de laço que sai por baixo e chega pela lateral de um elemento mais acima:
    // desce um pouco, contorna pela lateral (por fora dos dois) e sobe até a chegada.
    const below = s.y + ROUTE_MARGIN / 2;
    const outer = entrySide === 'left'
      ? Math.min(from.x - fs.w / 2, to.x - ts.w / 2) - ROUTE_MARGIN
      : Math.max(from.x + fs.w / 2, to.x + ts.w / 2) + ROUTE_MARGIN;
    const x0 = mid === null ? outer : (entrySide === 'left' ? Math.min(mid, outer) : Math.max(mid, outer));
    points = [s, { x: s.x, y: below }, { x: x0, y: below }, { x: x0, y: e.y }, e];
    middle = { axis: 'x', a: points[2], b: points[3] };
  } else if (exitSide === entrySide) {
    // Mesmo lado nos dois (ex.: linha de volta): contorna por fora dos dois elementos.
    if (isVertical(exitSide)) {
      const outer = exitSide === 'top'
        ? Math.min(from.y - fs.h / 2, to.y - ts.h / 2) - ROUTE_MARGIN
        : Math.max(from.y + fs.h / 2, to.y + ts.h / 2) + ROUTE_MARGIN;
      const y0 = mid === null ? outer : (exitSide === 'top' ? Math.min(mid, outer) : Math.max(mid, outer));
      points = [s, { x: s.x, y: y0 }, { x: e.x, y: y0 }, e];
      middle = { axis: 'y', a: points[1], b: points[2] };
    } else {
      const outer = exitSide === 'left'
        ? Math.min(from.x - fs.w / 2, to.x - ts.w / 2) - ROUTE_MARGIN
        : Math.max(from.x + fs.w / 2, to.x + ts.w / 2) + ROUTE_MARGIN;
      const x0 = mid === null ? outer : (exitSide === 'left' ? Math.min(mid, outer) : Math.max(mid, outer));
      points = [s, { x: x0, y: s.y }, { x: x0, y: e.y }, e];
      middle = { axis: 'x', a: points[1], b: points[2] };
    }
  } else if (isVertical(exitSide) && isVertical(entrySide)) {
    if (s.x === e.x) {
      points = [s, e];
    } else {
      const midY = mid === null ? (s.y + e.y) / 2 : clamp(mid, s.y, e.y);
      points = [s, { x: s.x, y: midY }, { x: e.x, y: midY }, e];
      middle = { axis: 'y', a: points[1], b: points[2] };
    }
  } else if (!isVertical(exitSide) && !isVertical(entrySide)) {
    if (s.y === e.y) {
      points = [s, e];
    } else {
      const midX = mid === null ? (s.x + e.x) / 2 : clamp(mid, s.x, e.x);
      points = [s, { x: midX, y: s.y }, { x: midX, y: e.y }, e];
      middle = { axis: 'x', a: points[1], b: points[2] };
    }
  } else if (!isVertical(exitSide)) {
    points = [s, { x: e.x, y: s.y }, e];
  } else {
    points = [s, { x: s.x, y: e.y }, e];
  }
  return { points: dedupe(points), exitSide, entrySide, middle };
}

// ---- Desvio de elementos no caminho ----

const OBSTACLE_PAD = 8; // folga em volta dos outros elementos
const DETOUR_GAP = 20; // distância do trecho do meio até o elemento contornado

function boxOf(node, pad) {
  const { w, h } = nodeSize(node);
  return { l: node.x - w / 2 - pad, r: node.x + w / 2 + pad, t: node.y - h / 2 - pad, b: node.y + h / 2 + pad };
}

// Trecho reto atravessa o interior da caixa? (encostar na borda não conta)
function segmentHits(p, q, box) {
  if (p.y === q.y) return p.y > box.t && p.y < box.b && Math.max(p.x, q.x) > box.l && Math.min(p.x, q.x) < box.r;
  return p.x > box.l && p.x < box.r && Math.max(p.y, q.y) > box.t && Math.min(p.y, q.y) < box.b;
}

// Caixas que a rota atravessa: outros elementos (com folga) e os próprios origem e destino
// (sem folga: a linha nasce e chega na borda deles, mas não pode voltar por dentro).
function hitBoxes(points, boxes) {
  const hit = [];
  for (const box of boxes) {
    for (let i = 1; i < points.length; i++) {
      if (segmentHits(points[i - 1], points[i], box)) { hit.push(box); break; }
    }
  }
  return hit;
}

function routeLength(points) {
  let total = 0;
  for (let i = 1; i < points.length; i++) total += Math.abs(points[i].x - points[i - 1].x) + Math.abs(points[i].y - points[i - 1].y);
  return total + points.length * 12; // cada dobra custa um pouco: prefere rotas mais simples
}

// Rota automática que atravessa algum elemento: tenta outros lados e outras posições do trecho
// do meio e fica com a mais curta que não atravessa nada; sem alternativa, mantém a original.
function avoidObstacles(route, from, to, nodes, allowed) {
  const boxes = nodes
    .filter((n) => n.id !== from.id && n.id !== to.id)
    .map((n) => boxOf(n, OBSTACLE_PAD))
    .concat([boxOf(from, 0), boxOf(to, 0)]);
  const hits = hitBoxes(route.points, boxes);
  if (hits.length === 0) return route;
  // Trecho do meio passando antes ou depois de cada elemento atravessado.
  const mids = new Set([null]);
  for (const box of hits) {
    if (box === boxes[boxes.length - 1] || box === boxes[boxes.length - 2]) continue;
    for (const v of [box.t - DETOUR_GAP, box.b + DETOUR_GAP, box.l - DETOUR_GAP, box.r + DETOUR_GAP]) mids.add(v);
  }
  let best = null;
  for (const exitSide of allowed.exits) {
    for (const entrySide of allowed.entries) {
      for (const mid of mids) {
        const candidate = routeEdge(from, to, { exitSide, entrySide, mid });
        if (mid !== null && !candidate.middle) continue;
        if (hitBoxes(candidate.points, boxes).length) continue;
        const cost = routeLength(candidate.points);
        if (!best || cost < best.cost) best = { route: candidate, cost };
      }
    }
  }
  return best ? best.route : route;
}

// Lados livres de um elemento, do mais perto ao mais longe do ponto de referência.
function sidesByDistance(node, toward) {
  return [...SIDES].sort((a, b) => {
    const pa = nodePort(node, a);
    const pb = nodePort(node, b);
    return Math.hypot(pa.x - toward.x, pa.y - toward.y) - Math.hypot(pb.x - toward.x, pb.y - toward.y);
  });
}

// Rotas de todas as linhas de um diagrama. Linhas com lados escolhidos primeiro, depois
// as automáticas normais e por fim as de volta (que escolhem um lado livre do destino).
// Automáticas: não entram por um lado de onde sai outra linha do elemento (e vice-versa);
// as duas saídas de um losango usam pontas diferentes; várias chegadas no mesmo lado são permitidas.
export function computeRoutes(d) {
  const byId = new Map(d.nodes.map((n) => [n.id, n]));
  const exits = new Map(); // nodeId → Set de lados usados como saída
  const entries = new Map(); // nodeId → Set de lados usados como chegada
  const setOf = (map, id) => (map.has(id) ? map.get(id) : map.set(id, new Set()).get(id));
  const routes = new Map();

  // auto: rota escolhida pela ferramenta (pode desviar de elementos no caminho).
  // Linha com lados escolhidos à mão (sem trecho do meio escolhido) só desvia pelo trecho do meio.
  const routeFor = (edge, from, to, opts, auto) => {
    let route = routeEdge(from, to, { ...opts, mid: opts.mid ?? edge.mid });
    if (!auto && !Number.isFinite(edge.mid)) {
      route = avoidObstacles(route, from, to, d.nodes, { exits: [route.exitSide], entries: [route.entrySide] });
    } else if (auto) {
      const fromExits = setOf(exits, from.id);
      const fromEntries = setOf(entries, from.id);
      const toExits = setOf(exits, to.id);
      const allowed = {
        exits: SIDES.filter((sd) => !fromEntries.has(sd) && !(from.type === 'decision' && fromExits.has(sd))),
        entries: SIDES.filter((sd) => !toExits.has(sd)),
      };
      route = avoidObstacles(route, from, to, d.nodes, allowed);
    }
    return route;
  };
  const commit = (edge, from, to, route) => {
    setOf(exits, from.id).add(route.exitSide);
    setOf(entries, to.id).add(route.entrySide);
    routes.set(edge.id, { ...route, labelAt: pointAlong(route.points, 0.5) });
  };
  const place = (edge, from, to, opts, auto = false) => commit(edge, from, to, routeFor(edge, from, to, opts, auto));

  const valid = d.edges.filter((e) => byId.has(e.from) && byId.has(e.to));
  // Trecho do meio escolhido à mão também conta como linha ajustada (não muda de rota).
  const manual = valid.filter((e) => e.fromSide || e.toSide || Number.isFinite(e.mid));
  const auto = valid.filter((e) => !e.fromSide && !e.toSide && !Number.isFinite(e.mid));

  for (const edge of manual) {
    const from = byId.get(edge.from);
    const to = byId.get(edge.to);
    const sides = defaultSides(from, to);
    place(edge, from, to, { exitSide: edge.fromSide ?? sides.exitSide, entrySide: edge.toSide ?? sides.entrySide });
  }

  const backEdges = [];
  for (const edge of auto) {
    const from = byId.get(edge.from);
    const to = byId.get(edge.to);
    const sides = defaultSides(from, to);
    if (sides.exitSide === 'left' && sides.entrySide === 'left') { backEdges.push(edge); continue; }
    let { exitSide, entrySide } = sides;
    const fromExits = setOf(exits, from.id);
    const fromEntries = setOf(entries, from.id);
    const toExits = setOf(exits, to.id);

    if (from.type === 'decision' && fromExits.has(exitSide)) {
      // A outra saída já usa essa ponta: esta sai por uma ponta livre.
      const beside = Math.abs(to.x - from.x) > (nodeSize(from).w + nodeSize(to).w) / 2;
      if (isVertical(exitSide)) {
        exitSide = to.x >= from.x ? 'right' : 'left';
        entrySide = beside ? 'top' : exitSide;
      } else {
        exitSide = to.y >= from.y ? 'bottom' : 'top';
        entrySide = beside ? (to.x >= from.x ? 'left' : 'right') : (exitSide === 'bottom' ? 'top' : 'bottom');
      }
    }
    // Não sair por onde algo chega, nem chegar por onde algo sai.
    if (fromEntries.has(exitSide)) {
      exitSide = sidesByDistance(from, to).find((sd) => !fromEntries.has(sd) && !(from.type === 'decision' && fromExits.has(sd))) ?? exitSide;
    }
    if (toExits.has(entrySide)) {
      entrySide = sidesByDistance(to, from).find((sd) => !toExits.has(sd)) ?? entrySide;
    }
    place(edge, from, to, { exitSide, entrySide }, true);
  }

  // Linhas de volta (laços), das mais curtas para as mais longas: chegam por uma lateral livre
  // do destino; saem pela mesma lateral da origem, ou por baixo se ela estiver ocupada.
  // Contornos de laços aninhados ficam afastados (16 px) para não se confundirem.
  const CONTOUR_GAP = 16;
  const contours = []; // { side, x, y1, y2 }
  const span = (edge) => Math.abs(byId.get(edge.from).y - byId.get(edge.to).y);
  for (const edge of [...backEdges].sort((a, b) => span(a) - span(b))) {
    const from = byId.get(edge.from);
    const to = byId.get(edge.to);
    const busy = (id, side) => setOf(exits, id).has(side) || setOf(entries, id).has(side);
    const entrySide = !busy(to.id, 'left') ? 'left' : !busy(to.id, 'right') ? 'right' : 'left';
    const exitSide = !busy(from.id, entrySide) ? entrySide : !busy(from.id, 'bottom') ? 'bottom' : entrySide;
    // O contorno passa por fora de todos os elementos que ficam na altura do laço.
    const top = Math.min(from.y, to.y);
    const bottom = Math.max(from.y, to.y) + nodeSize(from).h / 2 + ROUTE_MARGIN;
    const besides = d.nodes.filter((n) => n.y + nodeSize(n).h / 2 > top && n.y - nodeSize(n).h / 2 < bottom);
    let mid = entrySide === 'left'
      ? Math.min(...besides.map((n) => n.x - nodeSize(n).w / 2)) - ROUTE_MARGIN
      : Math.max(...besides.map((n) => n.x + nodeSize(n).w / 2)) + ROUTE_MARGIN;
    let route;
    for (let tries = 0; tries < 8; tries++) {
      route = routeFor(edge, from, to, { exitSide, entrySide, mid }, true);
      const seg = route.middle?.axis === 'x' ? route.middle : null;
      if (!seg) break;
      const y1 = Math.min(seg.a.y, seg.b.y);
      const y2 = Math.max(seg.a.y, seg.b.y);
      const side = route.entrySide;
      const clash = contours.find((c) => c.side === side && Math.abs(c.x - seg.a.x) < CONTOUR_GAP
        && Math.min(c.y2, y2) > Math.max(c.y1, y1));
      if (!clash) break;
      mid = side === 'left' ? clash.x - CONTOUR_GAP : clash.x + CONTOUR_GAP;
    }
    if (route.middle?.axis === 'x') {
      const { a, b } = route.middle;
      contours.push({ side: route.entrySide, x: a.x, y1: Math.min(a.y, b.y), y2: Math.max(a.y, b.y) });
    }
    commit(edge, from, to, route);
  }
  return routes;
}

// Ponto na fração t (0..1) do comprimento total da rota.
export function pointAlong(points, t) {
  if (points.length < 2) return { ...points[0] };
  const lengths = [];
  let total = 0;
  for (let i = 1; i < points.length; i++) {
    const len = Math.hypot(points[i].x - points[i - 1].x, points[i].y - points[i - 1].y);
    lengths.push(len);
    total += len;
  }
  let remaining = Math.min(1, Math.max(0, t)) * total;
  for (let i = 0; i < lengths.length; i++) {
    if (remaining <= lengths[i] || i === lengths.length - 1) {
      const f = lengths[i] === 0 ? 0 : Math.min(1, remaining / lengths[i]);
      const a = points[i];
      const b = points[i + 1];
      return { x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f };
    }
    remaining -= lengths[i];
  }
  return { ...points[points.length - 1] };
}
