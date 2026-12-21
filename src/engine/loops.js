import { outgoing, incoming, getNode } from '../model/diagram.js';

// Estrutura dos laços a partir da entrada:
// - linha de volta: u→h em que h vem antes de u em todo caminho da entrada (h domina u);
// - corpo do laço de h: h mais tudo que chega numa linha de volta de h sem passar por h.
// Retorna { backEdges: Map<edgeId, headerId>, loopBody: Map<headerId, Set<nodeId>> }.
export function analyzeLoops(d) {
  const backEdges = new Map();
  const loopBody = new Map();
  const start = d.nodes.find((n) => n.type === 'start');
  if (!start) return { backEdges, loopBody };

  const order = [start.id];
  const reachable = new Set(order);
  for (let i = 0; i < order.length; i++) {
    for (const e of outgoing(d, order[i])) {
      if (!reachable.has(e.to) && getNode(d, e.to)) {
        reachable.add(e.to);
        order.push(e.to);
      }
    }
  }

  const dom = new Map(order.map((id) => [id, id === start.id ? new Set([id]) : new Set(order)]));
  let changed = true;
  while (changed) {
    changed = false;
    for (const id of order) {
      if (id === start.id) continue;
      let next = null;
      for (const e of incoming(d, id)) {
        if (!reachable.has(e.from)) continue;
        const p = dom.get(e.from);
        next = next ? new Set([...next].filter((x) => p.has(x))) : new Set(p);
      }
      next = next ?? new Set();
      next.add(id);
      if (next.size !== dom.get(id).size) {
        dom.set(id, next);
        changed = true;
      }
    }
  }

  for (const e of d.edges) {
    if (!reachable.has(e.from) || !reachable.has(e.to)) continue;
    if (!dom.get(e.from).has(e.to)) continue;
    const header = e.to;
    backEdges.set(e.id, header);
    const body = loopBody.get(header) ?? new Set([header]);
    const stack = [e.from];
    while (stack.length) {
      const n = stack.pop();
      if (body.has(n)) continue;
      body.add(n);
      for (const p of incoming(d, n)) if (reachable.has(p.from)) stack.push(p.from);
    }
    loopBody.set(header, body);
  }
  return { backEdges, loopBody };
}
