// Conteúdo de uma aba (nós, linhas, cenários) e as regras de edição.

const CIRCLE_TYPES = ['start', 'end'];

export function randomId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return `d${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`;
}

export function nextId(items, prefix) {
  let max = 0;
  for (const item of items) {
    const match = new RegExp(`^${prefix}(\\d+)$`).exec(item.id);
    if (match) max = Math.max(max, Number(match[1]));
  }
  return `${prefix}${max + 1}`;
}

// Tamanho padrão (mínimo) e máximo de cada tipo de elemento. Círculos: largura = altura.
export const NODE_LIMITS = {
  start: { minW: 36, minH: 36, maxW: 96, maxH: 96 },
  end: { minW: 36, minH: 36, maxW: 96, maxH: 96 },
  action: { minW: 160, minH: 56, maxW: 480, maxH: 320 },
  decision: { minW: 140, minH: 80, maxW: 480, maxH: 320 },
};

// Tamanho dentro dos limites do tipo; valor que não é número vira o padrão.
export function clampSize(type, w, h) {
  const lim = NODE_LIMITS[type] ?? NODE_LIMITS.action;
  const fit = (v, min, max) => (Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : min);
  if (type === 'start' || type === 'end') {
    const side = fit(Math.max(Number.isFinite(w) ? w : 0, Number.isFinite(h) ? h : 0), lim.minW, lim.maxW);
    return { w: side, h: side };
  }
  return { w: fit(w, lim.minW, lim.maxW), h: fit(h, lim.minH, lim.maxH) };
}

export function createDiagram() {
  return { nodes: [], edges: [], scenarios: [] };
}

export function addNode(d, type, props = {}) {
  const node = { id: nextId(d.nodes, 'n'), type, x: 0, y: 0, ...props };
  d.nodes.push(node);
  return node;
}

export function getNode(d, id) {
  return d.nodes.find((n) => n.id === id);
}

export function updateNode(d, id, patch) {
  const node = getNode(d, id);
  if (node) Object.assign(node, patch);
}

export function removeNode(d, id) {
  d.nodes = d.nodes.filter((n) => n.id !== id);
  d.edges = d.edges.filter((e) => e.from !== id && e.to !== id);
}

export function removeNodes(d, ids) {
  const gone = new Set(ids);
  d.nodes = d.nodes.filter((n) => !gone.has(n.id));
  d.edges = d.edges.filter((e) => !gone.has(e.from) && !gone.has(e.to));
}

// Cópia dos nós escolhidos e das linhas que ligam dois deles (linhas para fora ficam de fora).
export function copyNodes(d, ids) {
  const keep = new Set(ids);
  return structuredClone({
    nodes: d.nodes.filter((n) => keep.has(n.id)),
    edges: d.edges.filter((e) => keep.has(e.from) && keep.has(e.to)),
  });
}

// Canto superior esquerdo do grupo copiado.
export function clipBounds(clip) {
  let minX = Infinity;
  let minY = Infinity;
  for (const n of clip.nodes) {
    const { w, h } = clampSize(n.type, n.w, n.h);
    minX = Math.min(minX, n.x - w / 2);
    minY = Math.min(minY, n.y - h / 2);
  }
  return Number.isFinite(minX) ? { minX, minY } : { minX: 0, minY: 0 };
}

// Cola uma cópia com ids novos, deslocada de dx/dy. Se a aba já tem círculo de saída,
// o do grupo (e as linhas dele) não é colado: skippedEnd = true.
export function pasteClip(d, clip, { dx = 0, dy = 0 } = {}) {
  const hasEnd = d.nodes.some((n) => n.type === 'end');
  const idMap = new Map();
  let skippedEnd = false;
  for (const src of clip.nodes) {
    if (src.type === 'end' && hasEnd) { skippedEnd = true; continue; }
    const node = { ...structuredClone(src), id: nextId(d.nodes, 'n'), x: src.x + dx, y: src.y + dy };
    d.nodes.push(node);
    idMap.set(src.id, node.id);
  }
  for (const src of clip.edges) {
    if (!idMap.has(src.from) || !idMap.has(src.to)) continue;
    const edge = { ...structuredClone(src), id: nextId(d.edges, 'e'), from: idMap.get(src.from), to: idMap.get(src.to) };
    delete edge.mid;
    d.edges.push(edge);
  }
  return { nodeIds: [...idMap.values()], skippedEnd };
}

export function removeEdge(d, id) {
  d.edges = d.edges.filter((e) => e.id !== id);
}

export function outgoing(d, id) {
  return d.edges.filter((e) => e.from === id);
}

export function incoming(d, id) {
  return d.edges.filter((e) => e.to === id);
}

// Rótulo da próxima saída de um losango: 'ask' (perguntar), o restante, ou null.
export function newEdgeLabel(d, fromId) {
  const from = getNode(d, fromId);
  if (!from || from.type !== 'decision') return null;
  const used = outgoing(d, fromId).map((e) => e.label);
  if (used.length === 0) return 'ask';
  if (used.length >= 2) return null;
  return used[0] === 'true' ? 'false' : 'true';
}

export function connect(d, fromId, toId, label) {
  let from = getNode(d, fromId);
  let to = getNode(d, toId);
  if (!from || !to) return { ok: false, reason: 'SELF' };
  if (from.id === to.id) return { ok: false, reason: 'SELF' };
  if (CIRCLE_TYPES.includes(from.type) && CIRCLE_TYPES.includes(to.type)) {
    return { ok: false, reason: 'BOTH_CIRCLES' };
  }
  if (from.type === 'end' || to.type === 'start') [from, to] = [to, from];
  if (to.type === 'start') return { ok: false, reason: 'INTO_START' };
  if (from.type === 'end') return { ok: false, reason: 'FROM_END' };

  const exits = outgoing(d, from.id);
  if (exits.some((e) => e.to === to.id)) return { ok: false, reason: 'DUPLICATE' };

  let edgeLabel;
  if (from.type === 'decision') {
    if (exits.length >= 2) return { ok: false, reason: 'DECISION_FULL' };
    if (exits.length === 0) {
      if (label !== 'true' && label !== 'false') return { ok: false, reason: 'LABEL_REQUIRED' };
      edgeLabel = label;
    } else {
      const remaining = exits[0].label === 'true' ? 'false' : 'true';
      if (label && label !== remaining) return { ok: false, reason: 'LABEL_TAKEN' };
      edgeLabel = remaining;
    }
  } else if (exits.length >= 1) {
    return { ok: false, reason: 'ACTION_HAS_EXIT' };
  }

  const edge = { id: nextId(d.edges, 'e'), from: from.id, to: to.id };
  if (edgeLabel) edge.label = edgeLabel;
  d.edges.push(edge);
  return { ok: true, edge };
}

const CONNECTION_MESSAGES = {
  SELF: 'Não dá para ligar um elemento a ele mesmo',
  BOTH_CIRCLES: 'Não dá para ligar a entrada ou a saída diretamente a outro círculo',
  DUPLICATE: 'Esses elementos já estão ligados',
  ACTION_HAS_EXIT: 'Este elemento já tem uma saída; cada retângulo (e a entrada) só pode ter uma',
  DECISION_FULL: 'Um losango só pode ter duas saídas: true e false',
  LABEL_REQUIRED: 'Escolha se esta saída do losango é true ou false',
  LABEL_TAKEN: 'Este losango já tem essa saída',
  INTO_START: 'Nenhuma linha pode chegar no círculo de entrada',
  FROM_END: 'Nenhuma linha pode sair do círculo de saída',
};

export function connectionMessage(reason) {
  return CONNECTION_MESSAGES[reason] ?? 'Não foi possível ligar esses elementos';
}

export function addScenario(d, props = {}) {
  const scenario = {
    id: nextId(d.scenarios, 's'),
    name: '',
    inputs: {},
    expectedOutputs: [],
    hideExpected: false,
    ...props,
  };
  delete scenario.expectedEnd;
  d.scenarios.push(scenario);
  return scenario;
}

export function updateScenario(d, id, patch) {
  const scenario = d.scenarios.find((s) => s.id === id);
  if (scenario) Object.assign(scenario, patch);
}

export function removeScenario(d, id) {
  d.scenarios = d.scenarios.filter((s) => s.id !== id);
}
