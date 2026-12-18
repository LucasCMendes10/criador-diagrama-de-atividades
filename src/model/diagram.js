// Modelo do diagrama (formato JSON estável, version 1) e regras de edição.

export const DIAGRAM_VERSION = 1;
const DEFAULT_SETTINGS = { showArrows: false, useForm: true, stepLimit: 500 };
const CIRCLE_TYPES = ['start', 'end'];

function randomId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return `d${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`;
}

function nextId(items, prefix) {
  let max = 0;
  for (const item of items) {
    const match = new RegExp(`^${prefix}(\\d+)$`).exec(item.id);
    if (match) max = Math.max(max, Number(match[1]));
  }
  return `${prefix}${max + 1}`;
}

export function createDiagram() {
  return {
    version: DIAGRAM_VERSION,
    id: randomId(),
    nodes: [],
    edges: [],
    scenarios: [],
    settings: { ...DEFAULT_SETTINGS },
  };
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
    expectedEnd: '',
    hideExpected: false,
    ...props,
  };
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

export function serialize(d) {
  return JSON.stringify(d);
}

const asText = (v) => (v === undefined || v === null ? '' : String(v));

// Dados vindos de fora (ex.: plugin) podem trazer números onde esperamos texto.
function normalizeNode(node) {
  const n = { ...node, x: Number(node.x) || 0, y: Number(node.y) || 0 };
  for (const key of ['text', 'condition', 'name']) {
    if (key in n) n[key] = asText(n[key]);
  }
  return n;
}

function normalizeScenario(s, i) {
  const inputs = {};
  for (const [k, v] of Object.entries(s?.inputs ?? {})) inputs[k] = asText(v);
  return {
    id: asText(s?.id) || `s${i + 1}`,
    name: asText(s?.name),
    inputs,
    expectedOutputs: Array.isArray(s?.expectedOutputs) ? s.expectedOutputs.map(asText) : [],
    expectedEnd: asText(s?.expectedEnd),
    hideExpected: Boolean(s?.hideExpected),
  };
}

export function deserialize(json) {
  let data;
  try {
    data = JSON.parse(json);
  } catch {
    throw new Error('O arquivo não é um diagrama válido (JSON com erro)');
  }
  if (!data || typeof data !== 'object') throw new Error('O arquivo não é um diagrama válido');
  if (data.version !== DIAGRAM_VERSION) {
    throw new Error(`Versão de diagrama não suportada: ${data.version}`);
  }
  if (!Array.isArray(data.nodes) || !Array.isArray(data.edges)) {
    throw new Error('O arquivo não é um diagrama válido (faltam elementos ou linhas)');
  }
  const settings = { ...DEFAULT_SETTINGS, ...(data.settings ?? {}) };
  if (!Number.isInteger(settings.stepLimit) || settings.stepLimit < 1) settings.stepLimit = DEFAULT_SETTINGS.stepLimit;
  return {
    version: DIAGRAM_VERSION,
    id: typeof data.id === 'string' ? data.id : randomId(),
    nodes: data.nodes.map(normalizeNode),
    edges: data.edges,
    scenarios: Array.isArray(data.scenarios) ? data.scenarios.map(normalizeScenario) : [],
    settings,
  };
}
