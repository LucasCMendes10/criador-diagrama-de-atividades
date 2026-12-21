import { parseAction, parseCondition, collectVariables } from '../lang/parser.js';

// Ação analisada do nó, ou null se o texto for inválido.
export function safeAction(node) {
  try {
    return parseAction(node.verb, node.text);
  } catch {
    return null;
  }
}

export function safeCondition(node) {
  try {
    return parseCondition(node.condition ?? '');
  } catch {
    return null;
  }
}

// Variáveis criadas/alteradas pelo nó.
export function nodeDefs(node) {
  if (node.type !== 'action') return [];
  const action = safeAction(node);
  if (!action || action.verb === 'exibir') return [];
  return [action.variable];
}

// Variáveis lidas pelo nó.
export function nodeUses(node) {
  if (node.type === 'decision') {
    const cond = safeCondition(node);
    return cond ? [...collectVariables(cond)] : [];
  }
  if (node.type !== 'action') return [];
  const action = safeAction(node);
  if (!action || action.verb === 'receber') return [];
  return [...collectVariables(action.expr)];
}

// Variáveis de "receber", na ordem dos nós e sem repetição.
export function receberVariables(d) {
  const names = [];
  for (const node of d.nodes) {
    if (node.type !== 'action' || node.verb !== 'receber') continue;
    const action = safeAction(node);
    if (action && !names.includes(action.variable)) names.push(action.variable);
  }
  return names;
}
