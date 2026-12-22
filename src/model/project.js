import { createDiagram, randomId, nextId, clampSize } from './diagram.js';

// Projeto (formato JSON version 2): várias abas, cada uma um diagrama independente.
// { version, id, settings: { showArrows, useForm, studentMode }, activeTabId,
//   tabs: [{ id, name, rule, nodes, edges, scenarios }] }  (rule: HTML da regra de negócio)

export const PROJECT_VERSION = 2;
const PROJECT_SETTINGS = { showArrows: true, useForm: true, studentMode: false };
const NOT_A_PROJECT = 'Este arquivo não é um projeto desta ferramenta';

const clone = (v) => structuredClone(v);

function freeTabName(p) {
  const used = new Set(p.tabs.map((t) => t.name));
  let n = 1;
  while (used.has(`Diagrama ${n}`)) n++;
  return `Diagrama ${n}`;
}

function uniqueName(p, name) {
  const used = new Set(p.tabs.map((t) => t.name));
  if (!used.has(name)) return name;
  let n = 2;
  while (used.has(`${name} (${n})`)) n++;
  return `${name} (${n})`;
}

export function createTab(p, name) {
  // Começa vazia: o aluno precisa lembrar de colocar a entrada e a saída.
  return { id: nextId(p.tabs, 't'), name: name ?? freeTabName(p), rule: '', ...createDiagram() };
}

export function createProject() {
  const p = { version: PROJECT_VERSION, id: randomId(), settings: { ...PROJECT_SETTINGS }, activeTabId: null, tabs: [] };
  const tab = createTab(p);
  p.tabs.push(tab);
  p.activeTabId = tab.id;
  return p;
}

export function getActiveTab(p) {
  return p.tabs.find((t) => t.id === p.activeTabId) ?? p.tabs[0];
}

export function setActiveTab(p, id) {
  if (p.tabs.some((t) => t.id === id)) p.activeTabId = id;
}

export function addTab(p) {
  const tab = createTab(p);
  p.tabs.push(tab);
  p.activeTabId = tab.id;
  return tab;
}

export function renameTab(p, id, name) {
  const tab = p.tabs.find((t) => t.id === id);
  const trimmed = String(name ?? '').trim();
  if (tab && trimmed) tab.name = trimmed;
}

export function duplicateTab(p, id) {
  const index = p.tabs.findIndex((t) => t.id === id);
  if (index === -1) return null;
  const copy = { ...clone(p.tabs[index]), id: nextId(p.tabs, 't') };
  copy.name = uniqueName(p, `${p.tabs[index].name} (cópia)`);
  p.tabs.splice(index + 1, 0, copy);
  p.activeTabId = copy.id;
  return copy;
}

export function removeTab(p, id) {
  const index = p.tabs.findIndex((t) => t.id === id);
  if (index === -1 || p.tabs.length === 1) return false;
  p.tabs.splice(index, 1);
  if (p.activeTabId === id) p.activeTabId = (p.tabs[index] ?? p.tabs[index - 1]).id;
  return true;
}

// Junta as abas de outro projeto. Um exercício em modo aluno não é aberto assim
// (as abas viriam com a regra e os cenários destravados): devolve 0.
export function mergeTabs(p, other) {
  if (other.settings?.studentMode) return 0;
  for (const tab of other.tabs) {
    const copy = { ...clone(tab), id: nextId(p.tabs, 't') };
    copy.name = uniqueName(p, tab.name);
    p.tabs.push(copy);
  }
  return other.tabs.length;
}

// Projeto só com as abas escolhidas. studentMode liga o modo aluno; um projeto que já está
// em modo aluno nunca sai dele.
export function subsetProject(p, tabIds, { studentMode = false } = {}) {
  const tabs = p.tabs.filter((t) => tabIds.includes(t.id)).map(clone);
  const settings = { ...p.settings, studentMode: Boolean(p.settings.studentMode || studentMode) };
  return { version: PROJECT_VERSION, id: randomId(), settings, activeTabId: tabs[0]?.id ?? null, tabs };
}

export function serializeProject(p) {
  return JSON.stringify(p);
}

const asText = (v) => (v === undefined || v === null ? '' : String(v));

const NODE_TYPES = ['start', 'end', 'action', 'decision'];
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isId = (v) => typeof v === 'string' && v !== '';

// Dados vindos de fora (ex.: plugin) podem trazer números onde esperamos texto.
function normalizeNode(node) {
  if (!isObject(node) || !isId(node.id) || !NODE_TYPES.includes(node.type)) throw new Error(NOT_A_PROJECT);
  const n = { ...node, x: Number(node.x) || 0, y: Number(node.y) || 0 };
  for (const key of ['text', 'condition']) {
    if (key in n) n[key] = asText(n[key]);
  }
  delete n.name;
  if (Number.isFinite(node.w) && Number.isFinite(node.h)) Object.assign(n, clampSize(n.type, node.w, node.h));
  else { delete n.w; delete n.h; }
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
    hideExpected: Boolean(s?.hideExpected),
  };
}

function normalizeEdge(edge) {
  if (!isObject(edge) || !isId(edge.id) || !isId(edge.from) || !isId(edge.to)) throw new Error(NOT_A_PROJECT);
  const e = { id: edge.id, from: edge.from, to: edge.to };
  if (edge.label === 'true' || edge.label === 'false') e.label = edge.label;
  const sides = ['top', 'right', 'bottom', 'left'];
  if (sides.includes(edge.fromSide)) e.fromSide = edge.fromSide;
  if (sides.includes(edge.toSide)) e.toSide = edge.toSide;
  if (Number.isFinite(edge.mid)) e.mid = edge.mid;
  return e;
}

function normalizeTab(tab, i) {
  if (!isObject(tab) || !Array.isArray(tab.nodes) || !Array.isArray(tab.edges)) throw new Error(NOT_A_PROJECT);
  return {
    id: asText(tab.id) || `t${i + 1}`,
    name: asText(tab.name).trim() || `Diagrama ${i + 1}`,
    rule: asText(tab.rule),
    nodes: tab.nodes.map(normalizeNode),
    edges: tab.edges.map(normalizeEdge),
    scenarios: Array.isArray(tab.scenarios) ? tab.scenarios.map(normalizeScenario) : [],
  };
}

export function deserializeProject(json) {
  let data;
  try {
    data = JSON.parse(json);
  } catch {
    throw new Error(NOT_A_PROJECT);
  }
  if (!data || typeof data !== 'object' || data.version !== PROJECT_VERSION
    || !Array.isArray(data.tabs) || data.tabs.length === 0) {
    throw new Error(NOT_A_PROJECT);
  }
  const tabs = [];
  for (const [i, raw] of data.tabs.entries()) {
    const tab = normalizeTab(raw, i);
    if (tabs.some((t) => t.id === tab.id)) tab.id = nextId(tabs, 't');
    tabs.push(tab);
  }
  const settings = { ...PROJECT_SETTINGS };
  for (const key of Object.keys(PROJECT_SETTINGS)) {
    if (typeof data.settings?.[key] === 'boolean') settings[key] = data.settings[key];
  }
  return {
    version: PROJECT_VERSION,
    id: typeof data.id === 'string' && data.id ? data.id : randomId(),
    settings,
    activeTabId: tabs.some((t) => t.id === data.activeTabId) ? data.activeTabId : tabs[0].id,
    tabs,
  };
}
