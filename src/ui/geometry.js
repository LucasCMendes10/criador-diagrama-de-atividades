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
