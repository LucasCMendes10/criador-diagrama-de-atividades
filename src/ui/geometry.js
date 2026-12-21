// Tamanhos das formas e pontos de ligação das linhas (x, y dos nós são o centro).

const NODE_SIZES = {
  start: { w: 36, h: 36 },
  end: { w: 36, h: 36 },
  action: { w: 160, h: 56 },
  decision: { w: 140, h: 80 },
};

export function nodeSize(node) {
  return NODE_SIZES[node.type] ?? NODE_SIZES.action;
}

// Distância do centro até a borda da forma na direção unitária (ux, uy).
function borderDistance(node, ux, uy) {
  const { w, h } = nodeSize(node);
  const a = w / 2;
  const b = h / 2;
  if (node.type === 'start' || node.type === 'end') return a;
  if (node.type === 'decision') return 1 / (Math.abs(ux) / a + Math.abs(uy) / b);
  const tx = ux === 0 ? Infinity : a / Math.abs(ux);
  const ty = uy === 0 ? Infinity : b / Math.abs(uy);
  return Math.min(tx, ty);
}

// Linha reta entre os centros, recortada na borda de cada forma.
export function edgeEndpoints(fromNode, toNode) {
  const dx = toNode.x - fromNode.x;
  const dy = toNode.y - fromNode.y;
  const len = Math.hypot(dx, dy);
  if (len === 0) return { x1: fromNode.x, y1: fromNode.y, x2: toNode.x, y2: toNode.y };
  const ux = dx / len;
  const uy = dy / len;
  const d1 = borderDistance(fromNode, ux, uy);
  const d2 = borderDistance(toNode, -ux, -uy);
  return {
    x1: fromNode.x + ux * d1,
    y1: fromNode.y + uy * d1,
    x2: toNode.x - ux * d2,
    y2: toNode.y - uy * d2,
  };
}

// ---- Rotas em ângulo reto (cotovelos automáticos simples) ----

const ROUTE_MARGIN = 40;
const LABEL_OFFSET = 22;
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

export function routeEdge(from, to, opts = {}) {
  const sides = defaultSides(from, to);
  const exitSide = opts.exitSide ?? sides.exitSide;
  const entrySide = opts.entrySide ?? sides.entrySide;
  const s = nodePort(from, exitSide);
  const e = nodePort(to, entrySide);
  const fs = nodeSize(from);
  const ts = nodeSize(to);
  let points;

  if (exitSide === entrySide) {
    // Mesmo lado nos dois (ex.: linha de volta): contorna por fora dos dois elementos.
    if (isVertical(exitSide)) {
      const y0 = exitSide === 'top'
        ? Math.min(from.y - fs.h / 2, to.y - ts.h / 2) - ROUTE_MARGIN
        : Math.max(from.y + fs.h / 2, to.y + ts.h / 2) + ROUTE_MARGIN;
      points = [s, { x: s.x, y: y0 }, { x: e.x, y: y0 }, e];
    } else {
      const x0 = exitSide === 'left'
        ? Math.min(from.x - fs.w / 2, to.x - ts.w / 2) - ROUTE_MARGIN
        : Math.max(from.x + fs.w / 2, to.x + ts.w / 2) + ROUTE_MARGIN;
      points = [s, { x: x0, y: s.y }, { x: x0, y: e.y }, e];
    }
  } else if (isVertical(exitSide) && isVertical(entrySide)) {
    const midY = (s.y + e.y) / 2;
    points = s.x === e.x ? [s, e] : [s, { x: s.x, y: midY }, { x: e.x, y: midY }, e];
  } else if (!isVertical(exitSide) && !isVertical(entrySide)) {
    const midX = (s.x + e.x) / 2;
    points = s.y === e.y ? [s, e] : [s, { x: midX, y: s.y }, { x: midX, y: e.y }, e];
  } else if (!isVertical(exitSide)) {
    points = [s, { x: e.x, y: s.y }, e];
  } else {
    points = [s, { x: s.x, y: e.y }, e];
  }
  return { points: dedupe(points), exitSide, entrySide };
}

function labelPoint(points) {
  const [a, b = a] = points;
  const len = Math.hypot(b.x - a.x, b.y - a.y);
  if (len === 0) return { x: a.x, y: a.y };
  const d = Math.min(LABEL_OFFSET, len / 2);
  return { x: a.x + ((b.x - a.x) / len) * d, y: a.y + ((b.y - a.y) / len) * d };
}

// Rotas de todas as linhas de um diagrama. Linhas normais primeiro, depois as de volta,
// para a de volta escolher um lado livre do destino.
export function computeRoutes(d) {
  const byId = new Map(d.nodes.map((n) => [n.id, n]));
  const used = new Set();
  const routes = new Map();
  const exitsUsed = new Map();
  const mark = (nodeId, side) => used.add(`${nodeId}:${side}`);
  const isUsed = (nodeId, side) => used.has(`${nodeId}:${side}`);
  const backEdges = [];

  for (const edge of d.edges) {
    const from = byId.get(edge.from);
    const to = byId.get(edge.to);
    if (!from || !to) continue;
    const sides = defaultSides(from, to);
    if (sides.exitSide === 'left' && sides.entrySide === 'left') { backEdges.push(edge); continue; }
    let opts = {};
    const taken = exitsUsed.get(from.id) ?? [];
    if (from.type === 'decision' && taken.includes(sides.exitSide)) {
      const side = to.x >= from.x ? 'right' : 'left';
      const beside = Math.abs(to.x - from.x) > (nodeSize(from).w + nodeSize(to).w) / 2;
      opts = { exitSide: side, entrySide: beside ? 'top' : side };
    }
    const route = routeEdge(from, to, opts);
    exitsUsed.set(from.id, [...taken, route.exitSide]);
    mark(from.id, route.exitSide);
    mark(to.id, route.entrySide);
    routes.set(edge.id, { ...route, labelAt: labelPoint(route.points) });
  }

  for (const edge of backEdges) {
    const from = byId.get(edge.from);
    const to = byId.get(edge.to);
    const side = isUsed(to.id, 'left') || isUsed(from.id, 'left') ? 'right' : 'left';
    const route = routeEdge(from, to, { exitSide: side, entrySide: side });
    mark(from.id, side);
    mark(to.id, side);
    routes.set(edge.id, { ...route, labelAt: labelPoint(route.points) });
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
