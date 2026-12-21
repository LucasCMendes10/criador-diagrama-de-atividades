import { test } from 'node:test';
import assert from 'node:assert/strict';
import { runScenario } from '../src/engine/scenarios.js';
import { build, start, end, exibir, idadeDiagram, contadorDiagram } from './helpers.js';

const scenario = (props) => ({
  id: 's1', name: 'x', inputs: {}, expectedOutputs: [], expectedEnd: '', hideExpected: false, ...props,
});

test('pass quando saída bate', () => {
  const r = runScenario(idadeDiagram(), scenario({ inputs: { idade: '15' }, expectedOutputs: ['menor'] }));
  assert.equal(r.status, 'pass');
  assert.deepEqual(r.outputs, ['menor']);
  assert.equal(r.endName, 'Menor');
  assert.deepEqual(r.mismatches, []);
});

test('fail quando saída diverge, com explicação', () => {
  const r = runScenario(idadeDiagram(), scenario({ inputs: { idade: '15' }, expectedOutputs: ['maior'] }));
  assert.equal(r.status, 'fail');
  assert.deepEqual(r.mismatches, ["Esperava 'maior', saiu 'menor'"]);
});

test('espaços nas pontas não importam, maiúsculas importam', () => {
  const ok = runScenario(idadeDiagram(), scenario({ inputs: { idade: '15' }, expectedOutputs: [' menor '] }));
  assert.equal(ok.status, 'pass');
  const ko = runScenario(idadeDiagram(), scenario({ inputs: { idade: '15' }, expectedOutputs: ['Menor'] }));
  assert.equal(ko.status, 'fail');
});

test('quantidade de saídas diferente', () => {
  const r = runScenario(idadeDiagram(), scenario({ inputs: { idade: '15' }, expectedOutputs: ['menor', 'fim'] }));
  assert.equal(r.status, 'fail');
  assert.ok(r.mismatches.includes('Esperava 2 saídas, saíram 1'));
});

test('círculo final esperado', () => {
  const ok = runScenario(idadeDiagram(), scenario({
    inputs: { idade: '15' }, expectedOutputs: ['menor'], expectedEnd: 'Menor',
  }));
  assert.equal(ok.status, 'pass');
  const ko = runScenario(idadeDiagram(), scenario({
    inputs: { idade: '15' }, expectedOutputs: ['menor'], expectedEnd: 'Maior',
  }));
  assert.equal(ko.status, 'fail');
  assert.deepEqual(ko.mismatches, ["Esperava terminar em 'Maior', terminou em 'Menor'"]);
});

test('loop infinito tem status próprio', () => {
  const d = contadorDiagram({ increment: false });
  d.settings.stepLimit = 30;
  const r = runScenario(d, scenario({ expectedOutputs: ['0'] }));
  assert.equal(r.status, 'loop');
  assert.equal(r.error.code, 'STEP_LIMIT');
});

test('falta de entrada vira erro MISSING_INPUT', () => {
  const r = runScenario(idadeDiagram(), scenario({ inputs: {}, expectedOutputs: ['menor'] }));
  assert.equal(r.status, 'error');
  assert.equal(r.error.code, 'MISSING_INPUT');
  assert.equal(r.error.variable, 'idade');
  assert.equal(r.error.nodeId, 'r');
  assert.match(r.error.message, /O cenário não tem valor para idade/);
});

test('entradas extras são ignoradas', () => {
  const r = runScenario(idadeDiagram(), scenario({
    inputs: { idade: '15', velho: 'x' }, expectedOutputs: ['menor'],
  }));
  assert.equal(r.status, 'pass');
});

test('erro de execução vira status error', () => {
  const r = runScenario(idadeDiagram({ withFalse: false }), scenario({
    inputs: { idade: '30' }, expectedOutputs: ['maior'],
  }));
  assert.equal(r.status, 'error');
  assert.equal(r.error.code, 'UNMAPPED_SCENARIO');
});

test('saída numérica formatada bate com o esperado', () => {
  const d = build({
    nodes: { s: start(), x: exibir('0.1 + 0.2'), f: end() },
    edges: [['s', 'x'], ['x', 'f']],
  });
  assert.equal(runScenario(d, scenario({ expectedOutputs: ['0.3'] })).status, 'pass');
});
