import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createRun } from '../src/engine/interpreter.js';
import {
  build, start, end, receber, calcular, exibir, idadeDiagram, contadorDiagram, whileDiagram, tabuadaDiagram,
} from './helpers.js';

// Roda até end/error respondendo os "ask" com a fila answers. Retorna os eventos.
function drain(run, answers = []) {
  const events = [];
  const queue = [...answers];
  for (let guard = 0; guard < 10000; guard++) {
    const ev = run.step();
    events.push(ev);
    if (ev.type === 'ask') {
      if (queue.length === 0) return events;
      run.provideInput(queue.shift());
    }
    if (ev.type === 'end' || ev.type === 'error') return events;
  }
  throw new Error('drain: não terminou');
}

const last = (events) => events[events.length - 1];

test('primeiro passo visita a entrada', () => {
  const run = createRun(idadeDiagram(), { inputs: { idade: '15' } });
  assert.equal(run.status, 'ready');
  assert.deepEqual(run.step(), { type: 'visit', nodeId: 's', viaEdgeId: null });
  assert.equal(run.status, 'running');
});

test('com inputs: menor de idade', () => {
  const run = createRun(idadeDiagram(), { inputs: { idade: '15' } });
  const events = drain(run);
  assert.deepEqual(run.outputs, ['menor']);
  assert.deepEqual(last(events), { type: 'end', nodeId: 'fim', viaEdgeId: 'e4' });
  assert.equal(run.status, 'ended');
  const recebeEvent = events.find((e) => e.nodeId === 'r');
  assert.deepEqual(recebeEvent.assigned, { name: 'idade', value: { type: 'number', value: 15 } });
  const decisionEvent = events.find((e) => e.nodeId === 'd');
  assert.equal(decisionEvent.branch, 'true');
  const showEvent = events.find((e) => e.nodeId === 'menor');
  assert.equal(showEvent.output, 'menor');
});

test('sem inputs: pergunta no receber e continua', () => {
  const run = createRun(idadeDiagram());
  run.step();
  const ask = run.step();
  assert.deepEqual(ask, { type: 'ask', nodeId: 'r', viaEdgeId: 'e1', variable: 'idade' });
  assert.equal(run.status, 'waiting');
  assert.throws(() => run.step());
  run.provideInput('20');
  assert.equal(run.status, 'running');
  assert.deepEqual(run.env.get('idade'), { type: 'number', value: 20 });
  drain(run);
  assert.deepEqual(run.outputs, ['maior']);
});

test('input vazio também pergunta', () => {
  const run = createRun(idadeDiagram(), { inputs: { idade: '' } });
  const events = drain(run);
  assert.equal(last(events).type, 'ask');
});

test('cenário não mapeado no losango', () => {
  const run = createRun(idadeDiagram({ withFalse: false }), { inputs: { idade: '20' } });
  const ev = last(drain(run));
  assert.equal(ev.type, 'error');
  assert.equal(ev.code, 'UNMAPPED_SCENARIO');
  assert.equal(ev.nodeId, 'd');
  assert.match(ev.message, /Cenário não mapeado/);
  assert.match(ev.message, /false/);
  assert.equal(run.status, 'error');
});

test('contador de 0 a 10: incrementa e exibir', () => {
  const run = createRun(contadorDiagram());
  const ev = last(drain(run));
  assert.equal(ev.type, 'end');
  assert.deepEqual(run.outputs, ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10', '11']);
});

test('laço sem incremento para na volta 101', () => {
  const ev = last(drain(createRun(contadorDiagram({ increment: false }))));
  assert.equal(ev.type, 'error');
  assert.equal(ev.code, 'LOOP_LIMIT');
  assert.equal(ev.nodeId, 'd');
  assert.equal(ev.message, 'Possível loop infinito: este laço passou de 100 voltas');
});

test('laço de exatamente 100 voltas termina', () => {
  const ev = last(drain(createRun(whileDiagram(100))));
  assert.equal(ev.type, 'end');
});

test('laço de 101 voltas é loop infinito', () => {
  const ev = last(drain(createRun(whileDiagram(101))));
  assert.equal(ev.code, 'LOOP_LIMIT');
});

test('laço dentro de laço: a contagem de dentro zera a cada volta de fora', () => {
  const run = createRun(tabuadaDiagram(11, 10));
  assert.equal(last(drain(run)).type, 'end');
  assert.equal(run.outputs.length, 110);
});

test('trava de segurança de passos', () => {
  const ev = last(drain(createRun(whileDiagram(50), { stepLimit: 40 })));
  assert.equal(ev.code, 'STEP_LIMIT');
  assert.equal(ev.message, 'Possível loop infinito: a bolinha passou por 40 elementos sem chegar ao fim');
});

test('voltar para c = 0 recria a variável e vira loop infinito', () => {
  const run = createRun(contadorDiagram({ loopBackToInit: true }));
  assert.equal(last(drain(run)).code, 'LOOP_LIMIT');
});

test('erro de tipos aponta o nó', () => {
  const d = build({
    nodes: { s: start(), r: receber('nome'), x: exibir('nome - 1'), f: end() },
    edges: [['s', 'r'], ['r', 'x'], ['x', 'f']],
  });
  const ev = last(drain(createRun(d, { inputs: { nome: 'Ana' } })));
  assert.equal(ev.type, 'error');
  assert.equal(ev.code, 'TYPE_MISMATCH');
  assert.equal(ev.nodeId, 'x');
});

test('variável não definida em tempo de execução', () => {
  const d = build({
    nodes: { s: start(), x: exibir('total'), f: end() },
    edges: [['s', 'x'], ['x', 'f']],
  });
  const ev = last(drain(createRun(d)));
  assert.equal(ev.code, 'UNDEFINED_VARIABLE');
  assert.equal(ev.variable, 'total');
});

test('ação sem saída: caminho sem fim', () => {
  const d = build({
    nodes: { s: start(), x: exibir('"oi"') },
    edges: [['s', 'x']],
  });
  const ev = last(drain(createRun(d)));
  assert.equal(ev.code, 'NO_PATH');
  assert.equal(ev.nodeId, 'x');
});

test('entrada sem saída: caminho sem fim', () => {
  const d = build({ nodes: { s: start() } });
  const ev = last(drain(createRun(d)));
  assert.equal(ev.code, 'NO_PATH');
  assert.equal(ev.nodeId, 's');
});

test('texto inválido vira erro no nó', () => {
  const d = build({
    nodes: { s: start(), x: calcular('a * 2'), f: end() },
    edges: [['s', 'x'], ['x', 'f']],
  });
  const ev = last(drain(createRun(d)));
  assert.equal(ev.code, 'PARSE');
  assert.equal(ev.nodeId, 'x');
});

// receber dentro de um laço: lê n, exibir n, repete enquanto n != 0
function lerAteZero() {
  return build({
    nodes: {
      s: start(), r: receber('n'), x: exibir('n'),
      d: { type: 'decision', condition: 'n != 0' }, f: end(),
    },
    edges: [['s', 'r'], ['r', 'x'], ['x', 'd'], ['d', 'r', 'true'], ['d', 'f', 'false']],
  });
}

test('receber em laço com inputs reaproveita o valor', () => {
  const run = createRun(lerAteZero(), { inputs: { n: '0' } });
  drain(run);
  assert.deepEqual(run.outputs, ['0']);
  const looping = createRun(lerAteZero(), { inputs: { n: '3' } });
  assert.equal(last(drain(looping)).code, 'LOOP_LIMIT');
});

test('receber em laço sem inputs pergunta a cada passada', () => {
  const run = createRun(lerAteZero());
  const events = drain(run, ['5', '7', '0']);
  assert.equal(events.filter((e) => e.type === 'ask').length, 3);
  assert.deepEqual(run.outputs, ['5', '7', '0']);
  assert.equal(last(events).type, 'end');
});

test('step depois do fim lança', () => {
  const run = createRun(idadeDiagram(), { inputs: { idade: '15' } });
  drain(run);
  assert.throws(() => run.step());
});

test('provideInput fora de espera lança', () => {
  const run = createRun(idadeDiagram());
  assert.throws(() => run.provideInput('1'));
});

test('entrada com vírgula decimal é recusada', () => {
  const ev = last(drain(createRun(idadeDiagram(), { inputs: { idade: '17,5' } })));
  assert.equal(ev.type, 'error');
  assert.equal(ev.code, 'INVALID_INPUT');
  assert.match(ev.message, /17\.5/);
});

test('entrada numérica (não texto) vinda do JSON é aceita', () => {
  const run = createRun(idadeDiagram(), { inputs: { idade: 15 } });
  drain(run);
  assert.deepEqual(run.outputs, ['menor']);
});

