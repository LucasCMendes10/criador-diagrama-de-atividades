// Monta diagramas para os testes a partir de uma descrição curta.
// nodes: { chave: { type, ...props } }  edges: [[deChave, paraChave, rotulo?], ...]
// Os ids dos nós são as próprias chaves, para facilitar as asserções.
import { createDiagram } from '../src/model/diagram.js';

export function build({ nodes, edges = [] }) {
  const d = createDiagram();
  for (const [id, props] of Object.entries(nodes)) {
    d.nodes.push({ id, x: 0, y: 0, ...props });
  }
  edges.forEach(([from, to, label], i) => {
    const edge = { id: `e${i + 1}`, from, to };
    if (label) edge.label = label;
    d.edges.push(edge);
  });
  return d;
}

export const start = () => ({ type: 'start' });
export const end = () => ({ type: 'end' });
export const receber = (text) => ({ type: 'action', verb: 'receber', text });
export const calcular = (text) => ({ type: 'action', verb: 'calcular', text });
export const exibir = (text) => ({ type: 'action', verb: 'exibir', text });
export const decision = (condition) => ({ type: 'decision', condition });

// Diagrama "maior ou menor de idade".
export function idadeDiagram({ withFalse = true } = {}) {
  const edges = [
    ['s', 'r'], ['r', 'd'],
    ['d', 'menor', 'true'], ['menor', 'fim'],
    ['maior', 'fim'],
  ];
  if (withFalse) edges.push(['d', 'maior', 'false']);
  return build({
    nodes: {
      s: start(),
      r: receber('idade'),
      d: decision('idade < 18'),
      menor: exibir('"menor"'),
      maior: exibir('"maior"'),
      fim: end(),
    },
    edges,
  });
}

// Contador: c = 0; enquanto c <= 10: c = c + 1; exibir c.
export function contadorDiagram({ increment = true, loopBackToInit = false } = {}) {
  const nodes = {
    s: start(),
    init: calcular('c = 0'),
    d: decision('c <= 10'),
    show: exibir('c'),
    fim: end(),
  };
  const edges = [['s', 'init'], ['init', 'd'], ['d', 'fim', 'false']];
  if (increment) {
    nodes.inc = calcular('c = c + 1');
    edges.push(['d', 'inc', 'true'], ['inc', 'show']);
  } else {
    edges.push(['d', 'show', 'true']);
  }
  edges.push(['show', loopBackToInit ? 'init' : 'd']);
  return build({ nodes, edges });
}

// Enquanto c < limite: c = c + 1. Dá exatamente `limit` voltas.
export function whileDiagram(limit) {
  return build({
    nodes: {
      s: start(), init: calcular('c = 0'), d: decision(`c < ${limit}`),
      inc: calcular('c = c + 1'), fim: end(),
    },
    edges: [['s', 'init'], ['init', 'd'], ['d', 'inc', 'true'], ['inc', 'd'], ['d', 'fim', 'false']],
  });
}

// Tabuada: laço de i (1..outer) com laço de j (1..inner) dentro, exibindo i * j.
export function tabuadaDiagram(outer, inner) {
  return build({
    nodes: {
      s: start(), initI: calcular('i = 1'), di: decision(`i <= ${outer}`),
      initJ: calcular('j = 1'), dj: decision(`j <= ${inner}`),
      show: exibir('i * j'), incJ: calcular('j = j + 1'), incI: calcular('i = i + 1'), fim: end(),
    },
    edges: [
      ['s', 'initI'], ['initI', 'di'], ['di', 'initJ', 'true'], ['di', 'fim', 'false'],
      ['initJ', 'dj'], ['dj', 'show', 'true'], ['dj', 'incI', 'false'],
      ['show', 'incJ'], ['incJ', 'dj'], ['incI', 'di'],
    ],
  });
}
