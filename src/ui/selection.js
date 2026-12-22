import { nodeSize } from './geometry.js';

// Ids dos elementos cuja caixa toca o retângulo { x1, y1, x2, y2 } (cantos em qualquer ordem).
export function nodesInRect(nodes, rect) {
  const left = Math.min(rect.x1, rect.x2);
  const right = Math.max(rect.x1, rect.x2);
  const top = Math.min(rect.y1, rect.y2);
  const bottom = Math.max(rect.y1, rect.y2);
  return nodes.filter((n) => {
    const { w, h } = nodeSize(n);
    return n.x + w / 2 >= left && n.x - w / 2 <= right && n.y + h / 2 >= top && n.y - h / 2 <= bottom;
  }).map((n) => n.id);
}
