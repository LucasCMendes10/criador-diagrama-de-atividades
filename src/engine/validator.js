import { parseAction, parseCondition } from '../lang/parser.js';
import { outgoing, incoming } from '../model/diagram.js';
import { nodeDefs, nodeUses } from './analysis.js';

// Issue: { severity: 'error'|'warning', code, nodeId?, message }

const issueError = (code, message, nodeId) => ({ severity: 'error', code, nodeId, message });
const issueWarning = (code, message, nodeId) => ({ severity: 'warning', code, nodeId, message });

// Falta de entrada/saída só é avisada ao executar (o aluno deve lembrar sozinho).
export const RUN_ONLY_CODES = ['NO_START', 'NO_END'];

// Problemas mostrados no quadro enquanto o aluno desenha.
export function boardIssues(issues) {
  return issues.filter((i) => !RUN_ONLY_CODES.includes(i.code));
}

export function hasErrors(issues) {
  return issues.some((i) => i.severity === 'error');
}

function reachableFrom(d, startIds) {
  const seen = new Set(startIds);
  const queue = [...startIds];
  while (queue.length) {
    const id = queue.shift();
    for (const e of outgoing(d, id)) {
      if (!seen.has(e.to)) { seen.add(e.to); queue.push(e.to); }
    }
  }
  return seen;
}

function reachingTo(d, targetIds) {
  const seen = new Set(targetIds);
  const queue = [...targetIds];
  while (queue.length) {
    const id = queue.shift();
    for (const e of incoming(d, id)) {
      if (!seen.has(e.from)) { seen.add(e.from); queue.push(e.from); }
    }
  }
  return seen;
}

function checkStructure(d, issues) {
  const starts = d.nodes.filter((n) => n.type === 'start');
  if (starts.length === 0) issues.push(issueError('NO_START', 'Falta o círculo verde de entrada'));
  if (starts.length > 1) {
    for (const s of starts) issues.push(issueError('MULTIPLE_START', 'Só pode existir um círculo verde de entrada', s.id));
  }
  const ends = d.nodes.filter((n) => n.type === 'end');
  if (ends.length === 0) issues.push(issueError('NO_END', 'Falta o círculo vermelho de saída'));
  if (ends.length > 1) {
    for (const e of ends) {
      issues.push(issueError('MULTIPLE_END', 'Só pode existir um círculo de saída; ligue todos os caminhos a ele', e.id));
    }
  }

  for (const node of d.nodes) {
    const exits = outgoing(d, node.id);
    if (exits.length === 0 && incoming(d, node.id).length === 0) {
      issues.push(issueError('ISOLATED', 'Este elemento não está ligado a nada', node.id));
      continue;
    }
    if (node.type === 'action' && exits.length === 0) {
      issues.push(issueError('ACTION_NO_EXIT', 'Este retângulo não tem linha de saída', node.id));
    }
    if (node.type === 'decision') {
      if (exits.length === 0) {
        issues.push(issueError('DECISION_NO_EXIT', 'Este losango não tem nenhuma saída', node.id));
      } else if (exits.length === 1) {
        const missing = exits[0].label === 'true' ? 'false' : 'true';
        issues.push(issueWarning('DECISION_ONE_BRANCH',
          `Este losango tem só a saída ${exits[0].label}; se o resultado for ${missing}, a bolinha vai parar aqui`, node.id));
      }
    }
  }
}

function checkTexts(d, issues) {
  for (const node of d.nodes) {
    try {
      if (node.type === 'action') parseAction(node.verb, node.text);
      if (node.type === 'decision') parseCondition(node.condition ?? '');
    } catch (err) {
      issues.push(issueError('INVALID_TEXT', err.message, node.id));
    }
  }

  const byName = new Map();
  for (const node of d.nodes) {
    if (node.type !== 'action' || node.verb !== 'receber') continue;
    for (const name of nodeDefs(node)) {
      if (!byName.has(name)) byName.set(name, []);
      byName.get(name).push(node.id);
    }
  }
  for (const [name, ids] of byName) {
    if (ids.length < 2) continue;
    for (const id of ids) {
      issues.push(issueError('DUPLICATE_RECEBER',
        `A variável ${name} já é recebida em outro retângulo; use um nome diferente`, id));
    }
  }
}

// Caminho que não chega na saída: marca só onde ele quebra, e não tudo o que vem antes.
// Entre os elementos travados (alcançáveis e sem caminho até a saída), os "fundos" são os grupos
// de onde a bolinha não sai para outro elemento travado: um beco sem saída (já tem erro próprio)
// ou um laço fechado (marca os losangos dele, ou todos se não houver losango).
function checkPaths(d, issues, reachable) {
  const ends = d.nodes.filter((n) => n.type === 'end').map((n) => n.id);
  if (ends.length === 0) return;
  const canFinish = reachingTo(d, ends);
  const stuck = new Set([...reachable].filter((id) => !canFinish.has(id)));
  if (stuck.size === 0) return;
  const flagged = new Set(issues.filter((i) => i.code === 'ACTION_NO_EXIT' || i.code === 'DECISION_NO_EXIT').map((i) => i.nodeId));
  const byId = new Map(d.nodes.map((n) => [n.id, n]));
  for (const component of stronglyConnected(d, stuck)) {
    const members = new Set(component);
    const leavesToStuck = component.some((id) => outgoing(d, id).some((e) => stuck.has(e.to) && !members.has(e.to)));
    if (leavesToStuck) continue; // o problema está mais adiante
    const loop = component.length > 1 || outgoing(d, component[0]).some((e) => e.to === component[0]);
    if (!loop) {
      if (!flagged.has(component[0])) {
        issues.push(issueError('NO_PATH_TO_END', 'Daqui a bolinha nunca chega num círculo vermelho de saída', component[0]));
      }
      continue;
    }
    const decisions = component.filter((id) => byId.get(id).type === 'decision');
    for (const id of decisions.length ? decisions : component) {
      issues.push(issueError('NO_PATH_TO_END', 'Este laço nunca deixa a bolinha chegar na saída', id));
    }
  }
}

// Elementos ligados que nenhum caminho da entrada alcança: a bolinha nunca passa por eles.
function checkReachability(d, issues, reachable) {
  const isolated = new Set(issues.filter((i) => i.code === 'ISOLATED').map((i) => i.nodeId));
  for (const node of d.nodes) {
    if (reachable.has(node.id) || isolated.has(node.id)) continue;
    issues.push(issueWarning('UNREACHABLE',
      'A bolinha nunca passa por aqui: nenhum caminho da entrada chega neste elemento', node.id));
  }
}

// Variáveis definidas em todos os caminhos (must) e em algum caminho (may) até cada nó.
function checkVariables(d, issues, startId, reachable) {
  const nodes = d.nodes.filter((n) => reachable.has(n.id));
  const all = new Set(nodes.flatMap(nodeDefs));
  const mustOut = new Map(nodes.map((n) => [n.id, new Set(all)]));
  const mayOut = new Map(nodes.map((n) => [n.id, new Set()]));
  const mustIn = new Map();
  const mayIn = new Map();

  let changed = true;
  while (changed) {
    changed = false;
    for (const node of nodes) {
      const preds = incoming(d, node.id).map((e) => e.from).filter((id) => reachable.has(id));
      let must;
      const may = new Set();
      if (node.id === startId) {
        must = new Set();
      } else {
        must = null;
        for (const p of preds) {
          const out = mustOut.get(p);
          must = must ? new Set([...must].filter((v) => out.has(v))) : new Set(out);
          for (const v of mayOut.get(p)) may.add(v);
        }
        must ??= new Set();
      }
      mustIn.set(node.id, must);
      mayIn.set(node.id, may);
      const defs = nodeDefs(node);
      const newMust = new Set([...must, ...defs]);
      const newMay = new Set([...may, ...defs]);
      if (newMust.size !== mustOut.get(node.id).size || [...newMust].some((v) => !mustOut.get(node.id).has(v))) {
        mustOut.set(node.id, newMust);
        changed = true;
      }
      if (newMay.size !== mayOut.get(node.id).size) {
        mayOut.set(node.id, newMay);
        changed = true;
      }
    }
  }

  for (const node of nodes) {
    for (const name of new Set(nodeUses(node))) {
      if (!mayIn.get(node.id).has(name)) {
        issues.push(issueError('UNDEFINED_VARIABLE',
          `A variável ${name} é usada aqui, mas nenhum passo antes cria ela`, node.id));
      } else if (!mustIn.get(node.id).has(name)) {
        issues.push(issueWarning('MAYBE_UNDEFINED',
          `A variável ${name} só é criada em alguns caminhos até aqui; em outros ela não vai existir`, node.id));
      }
    }
  }
}

// Componentes fortemente conexos (Tarjan) para achar laços; keep limita a um grupo de elementos.
function stronglyConnected(d, keep = null) {
  let index = 0;
  const indices = new Map();
  const low = new Map();
  const stack = [];
  const onStack = new Set();
  const components = [];

  function visit(id) {
    indices.set(id, index);
    low.set(id, index);
    index++;
    stack.push(id);
    onStack.add(id);
    for (const e of outgoing(d, id)) {
      if (keep && !keep.has(e.to)) continue;
      if (!indices.has(e.to)) {
        visit(e.to);
        low.set(id, Math.min(low.get(id), low.get(e.to)));
      } else if (onStack.has(e.to)) {
        low.set(id, Math.min(low.get(id), indices.get(e.to)));
      }
    }
    if (low.get(id) === indices.get(id)) {
      const component = [];
      let member;
      do {
        member = stack.pop();
        onStack.delete(member);
        component.push(member);
      } while (member !== id);
      components.push(component);
    }
  }

  for (const node of d.nodes) {
    if (keep && !keep.has(node.id)) continue;
    if (!indices.has(node.id)) visit(node.id);
  }
  return components;
}

function checkLoops(d, issues) {
  const byId = new Map(d.nodes.map((n) => [n.id, n]));
  for (const component of stronglyConnected(d)) {
    if (component.length < 2) continue;
    const members = new Set(component);
    const changedInLoop = new Set(component.flatMap((id) => nodeDefs(byId.get(id))));
    for (const id of component) {
      const node = byId.get(id);
      if (node.type !== 'decision') continue;
      // Só o losango que pode sair do laço decide se ele termina; um "se" interno não.
      if (!outgoing(d, id).some((e) => !members.has(e.to))) continue;
      const uses = nodeUses(node);
      if (uses.length > 0 && !uses.some((v) => changedInLoop.has(v))) {
        issues.push(issueWarning('LOOP_NO_CHANGE',
          'Nenhum passo dentro deste laço muda as variáveis da condição; o resultado nunca vai mudar', id));
      }
    }
  }
}

export function validate(d) {
  const issues = [];
  checkStructure(d, issues);
  checkTexts(d, issues);
  const starts = d.nodes.filter((n) => n.type === 'start');
  if (starts.length === 1) {
    const reachable = reachableFrom(d, [starts[0].id]);
    checkPaths(d, issues, reachable);
    checkReachability(d, issues, reachable);
    checkVariables(d, issues, starts[0].id, reachable);
  }
  checkLoops(d, issues);
  return issues;
}
