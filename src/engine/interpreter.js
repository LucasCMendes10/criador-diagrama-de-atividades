import { LangError } from '../lang/errors.js';
import { parseAction, parseCondition } from '../lang/parser.js';
import { evaluate, evaluateCondition } from '../lang/evaluator.js';
import { inferInput, formatValue, inputProblem } from '../lang/values.js';
import { getNode, outgoing } from '../model/diagram.js';

export const DEFAULT_STEP_LIMIT = 500;

// Execução passo a passo: cada step() leva a bolinha a um elemento e o executa.
// Eventos: visit | ask | end | error (ver plano, Task 6).
class Run {
  constructor(d, { inputs = {}, stepLimit } = {}) {
    this.diagram = d;
    this.inputs = inputs;
    this.stepLimit = [stepLimit, d.settings?.stepLimit].find((v) => Number.isInteger(v) && v > 0) ?? DEFAULT_STEP_LIMIT;
    this.status = 'ready';
    this.env = new Map();
    this.outputs = [];
    this.steps = 0;
    this.current = null;
    this.nextEdge = null;
    this.pendingVariable = null;
  }

  step() {
    if (this.status === 'waiting') throw new Error('A execução está esperando um valor (provideInput)');
    if (this.status === 'ended' || this.status === 'error') throw new Error('A execução já terminou');

    if (this.status === 'ready') {
      this.status = 'running';
      const start = this.diagram.nodes.find((n) => n.type === 'start');
      if (!start) return this.fail('NO_PATH', 'Falta o círculo verde de entrada', null);
      return this.enter(start, null);
    }

    const node = this.current;
    const edge = node.type === 'decision' ? this.nextEdge : outgoing(this.diagram, node.id)[0];
    if (!edge) {
      return this.fail('NO_PATH', 'Caminho sem fim: não há linha saindo daqui', node.id);
    }
    const target = getNode(this.diagram, edge.to);
    if (!target) return this.fail('NO_PATH', 'Caminho sem fim: a linha não leva a nenhum elemento', node.id);
    return this.enter(target, edge.id);
  }

  provideInput(raw) {
    if (this.status !== 'waiting') throw new Error('A execução não está esperando um valor');
    this.env.set(this.pendingVariable, inferInput(raw));
    this.pendingVariable = null;
    this.status = 'running';
  }

  fail(code, message, nodeId, extra = {}) {
    this.status = 'error';
    return { type: 'error', code, message, nodeId, ...extra };
  }

  enter(node, viaEdgeId) {
    if (this.steps >= this.stepLimit) {
      return this.fail('STEP_LIMIT',
        `Possível loop infinito: a bolinha passou por ${this.stepLimit} elementos sem chegar ao fim`, node.id);
    }
    this.steps++;
    this.current = node;
    this.nextEdge = null;
    try {
      return this.execute(node, viaEdgeId);
    } catch (err) {
      if (!(err instanceof LangError)) throw err;
      const extra = err.variable ? { variable: err.variable } : {};
      return this.fail(err.code, err.message, node.id, extra);
    }
  }

  execute(node, viaEdgeId) {
    const visit = { type: 'visit', nodeId: node.id, viaEdgeId };
    switch (node.type) {
      case 'start':
        return visit;
      case 'end':
        this.status = 'ended';
        return { type: 'end', nodeId: node.id, viaEdgeId, name: node.name ?? '' };
      case 'decision': {
        const holds = evaluateCondition(parseCondition(node.condition ?? ''), this.env);
        const branch = holds ? 'true' : 'false';
        this.nextEdge = outgoing(this.diagram, node.id).find((e) => e.label === branch) ?? null;
        if (!this.nextEdge) {
          return this.fail('UNMAPPED_SCENARIO',
            `Cenário não mapeado: não existe a saída ${branch} neste losango`, node.id);
        }
        return { ...visit, branch };
      }
      case 'action':
        return this.executeAction(node, visit);
      default:
        throw new LangError('PARSE', `Elemento desconhecido: ${node.type}`);
    }
  }

  executeAction(node, visit) {
    const action = parseAction(node.verb, node.text);
    if (action.verb === 'receber') {
      const given = this.inputs[action.variable];
      const raw = typeof given === 'number' ? String(given) : given;
      if (typeof raw === 'string' && raw.trim() !== '') {
        const problem = inputProblem(raw);
        if (problem) throw new LangError('INVALID_INPUT', problem, { variable: action.variable });
        const value = inferInput(raw);
        this.env.set(action.variable, value);
        return { ...visit, assigned: { name: action.variable, value } };
      }
      this.status = 'waiting';
      this.pendingVariable = action.variable;
      return { type: 'ask', nodeId: node.id, viaEdgeId: visit.viaEdgeId, variable: action.variable };
    }
    const value = evaluate(action.expr, this.env);
    if (action.verb === 'calcular') {
      this.env.set(action.variable, value);
      return { ...visit, assigned: { name: action.variable, value } };
    }
    const output = formatValue(value);
    this.outputs.push(output);
    return { ...visit, output };
  }
}

export function createRun(d, opts = {}) {
  return new Run(d, opts);
}
