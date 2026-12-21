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
export const end = (name = '') => ({ type: 'end', name });
export const receber = (text) => ({ type: 'action', verb: 'receber', text });
export const calcular = (text) => ({ type: 'action', verb: 'calcular', text });
export const exibir = (text) => ({ type: 'action', verb: 'exibir', text });
export const decision = (condition) => ({ type: 'decision', condition });

// Diagrama "maior ou menor de idade".
export function idadeDiagram({ withFalse = true } = {}) {
  const edges = [
    ['s', 'r'], ['r', 'd'],
    ['d', 'menor', 'true'], ['menor', 'fimMenor'],
    ['maior', 'fimMaior'],
  ];
  if (withFalse) edges.push(['d', 'maior', 'false']);
  return build({
    nodes: {
      s: start(),
      r: receber('idade'),
      d: decision('idade < 18'),
      menor: exibir('"menor"'),
      maior: exibir('"maior"'),
      fimMenor: end('Menor'),
      fimMaior: end('Maior'),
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
    fim: end('Fim'),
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
