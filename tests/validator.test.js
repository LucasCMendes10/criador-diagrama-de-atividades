import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validate, hasErrors, boardIssues, RUN_ONLY_CODES } from '../src/engine/validator.js';
import { createDiagram } from '../src/model/diagram.js';
import { nodeDefs, nodeUses, receberVariables } from '../src/engine/analysis.js';
import {
  build, start, end, receber, calcular, exibir, decision, idadeDiagram, contadorDiagram,
} from './helpers.js';

const codes = (issues) => issues.map((i) => `${i.code}${i.nodeId ? `@${i.nodeId}` : ''}`).sort();

test('análise: defs e uses por nó', () => {
  assert.deepEqual(nodeDefs(receber('idade')), ['idade']);
  assert.deepEqual(nodeDefs(calcular('m = a + b')), ['m']);
  assert.deepEqual(nodeDefs(exibir('m')), []);
  assert.deepEqual(nodeDefs(calcular('a * 2')), []);
  assert.deepEqual(nodeUses(calcular('m = a + b')).sort(), ['a', 'b']);
  assert.deepEqual(nodeUses(exibir('"x" + m')), ['m']);
  assert.deepEqual(nodeUses(decision('a < b e c = 1')).sort(), ['a', 'b', 'c']);
  assert.deepEqual(nodeUses(receber('idade')), []);
  assert.deepEqual(nodeUses(start()), []);
});

test('análise: receberVariables na ordem, sem repetição, só válidos', () => {
  const d = build({
    nodes: { a: receber('nome'), b: receber('idade'), c: receber('nome'), x: receber('má') },
  });
  assert.deepEqual(receberVariables(d), ['nome', 'idade']);
});

test('diagrama válido não tem problemas', () => {
  assert.deepEqual(validate(idadeDiagram()), []);
});

test('entrada e saída obrigatórias', () => {
  const semStart = build({ nodes: { a: exibir('"x"'), f: end() }, edges: [['a', 'f']] });
  assert.ok(codes(validate(semStart)).includes('NO_START'));
  const doisStarts = build({
    nodes: { s1: start(), s2: start(), a: exibir('"x"'), f: end() },
    edges: [['s1', 'a'], ['s2', 'a'], ['a', 'f']],
  });
  assert.deepEqual(codes(validate(doisStarts)), ['MULTIPLE_START@s1', 'MULTIPLE_START@s2']);
  const semEnd = build({ nodes: { s: start(), a: exibir('"x"') }, edges: [['s', 'a']] });
  assert.ok(codes(validate(semEnd)).includes('NO_END'));
});

test('elemento solto', () => {
  const d = idadeDiagram();
  d.nodes.push({ id: 'solto', type: 'action', verb: 'exibir', text: '"oi"', x: 0, y: 0 });
  assert.deepEqual(codes(validate(d)), ['ISOLATED@solto']);
});

test('texto inválido nas ações e condições', () => {
  const d = idadeDiagram();
  d.nodes.find((n) => n.id === 'menor').verb = 'calcular';
  d.nodes.find((n) => n.id === 'menor').text = 'idade * 2';
  const issues = validate(d);
  const issue = issues.find((i) => i.code === 'INVALID_TEXT');
  assert.equal(issue.nodeId, 'menor');
  assert.match(issue.message, /resultado não guardado/);

  const semVerbo = idadeDiagram();
  delete semVerbo.nodes.find((n) => n.id === 'menor').verb;
  assert.ok(codes(validate(semVerbo)).includes('INVALID_TEXT@menor'));

  const condicaoVazia = idadeDiagram();
  condicaoVazia.nodes.find((n) => n.id === 'd').condition = '';
  assert.ok(codes(validate(condicaoVazia)).includes('INVALID_TEXT@d'));
});

test('ação sem saída e losango sem saída são erros', () => {
  const d = build({
    nodes: { s: start(), a: exibir('"x"'), f: end() },
    edges: [['s', 'a']],
  });
  d.nodes.push({ id: 'g', type: 'end', x: 0, y: 0 });
  const issues = codes(validate(d));
  assert.ok(issues.includes('ACTION_NO_EXIT@a'));

  const semSaidas = build({
    nodes: { s: start(), r: receber('x'), d: decision('x > 1'), f: end() },
    edges: [['s', 'r'], ['r', 'd']],
  });
  assert.ok(codes(validate(semSaidas)).includes('DECISION_NO_EXIT@d'));
});

test('losango com uma saída só é aviso, não bloqueia', () => {
  const d = idadeDiagram({ withFalse: false });
  // o ramo "maior" fica solto sem a linha false; remove para isolar o caso
  d.nodes = d.nodes.filter((n) => n.id !== 'maior');
  d.edges = d.edges.filter((e) => e.from !== 'maior');
  const issues = validate(d);
  assert.deepEqual(codes(issues), ['DECISION_ONE_BRANCH@d']);
  assert.equal(issues[0].severity, 'warning');
  assert.equal(hasErrors(issues), false);
});

test('ciclo sem saída é erro NO_PATH_TO_END', () => {
  const d = build({
    nodes: {
      s: start(), a: calcular('x = 1'), b: decision('x > 0'), f: end(), z: exibir('"nunca"'),
    },
    edges: [['s', 'a'], ['a', 'b'], ['b', 'a', 'true'], ['z', 'f']],
  });
  const issues = codes(validate(d));
  assert.ok(issues.includes('NO_PATH_TO_END@a'));
  assert.ok(issues.includes('NO_PATH_TO_END@b'));
});

test('receber duplicado', () => {
  const d = build({
    nodes: { s: start(), r1: receber('idade'), r2: receber('idade'), f: end() },
    edges: [['s', 'r1'], ['r1', 'r2'], ['r2', 'f']],
  });
  const issues = codes(validate(d));
  assert.ok(issues.includes('DUPLICATE_RECEBER@r1'));
  assert.ok(issues.includes('DUPLICATE_RECEBER@r2'));
});

test('variável nunca definida é erro', () => {
  const d = build({
    nodes: { s: start(), a: exibir('total'), f: end() },
    edges: [['s', 'a'], ['a', 'f']],
  });
  const issue = validate(d).find((i) => i.code === 'UNDEFINED_VARIABLE');
  assert.equal(issue.nodeId, 'a');
  assert.equal(issue.severity, 'error');
  assert.match(issue.message, /total/);
});

test('variável definida só em um ramo é aviso', () => {
  const d = build({
    nodes: {
      s: start(), r: receber('x'), d: decision('x > 1'),
      def: calcular('total = x * 2'), out: exibir('total'), f: end(),
    },
    edges: [['s', 'r'], ['r', 'd'], ['d', 'def', 'true'], ['d', 'out', 'false'], ['def', 'out'], ['out', 'f']],
  });
  const issues = validate(d);
  assert.deepEqual(codes(issues), ['MAYBE_UNDEFINED@out']);
  assert.equal(issues[0].severity, 'warning');
});

test('calcular que usa a própria variável antes de criá-la é erro', () => {
  const d = build({
    nodes: { s: start(), a: calcular('c = c + 1'), f: end() },
    edges: [['s', 'a'], ['a', 'f']],
  });
  assert.ok(codes(validate(d)).includes('UNDEFINED_VARIABLE@a'));
});

test('contador com incremento é válido', () => {
  assert.deepEqual(validate(contadorDiagram()), []);
});

test('laço que não muda a variável da condição gera aviso', () => {
  const issues = validate(contadorDiagram({ increment: false }));
  assert.deepEqual(codes(issues), ['LOOP_NO_CHANGE@d']);
  assert.equal(issues[0].severity, 'warning');
});

test('hasErrors', () => {
  assert.equal(hasErrors([{ severity: 'warning' }]), false);
  assert.equal(hasErrors([{ severity: 'warning' }, { severity: 'error' }]), true);
});

test('se dentro de laço não ganha aviso de laço', () => {
  const d = build({
    nodes: {
      s: start(), r: receber('n'), init: calcular('i = 0'),
      loop: decision('i < 3'), inner: decision('n > 5'),
      big: exibir('"grande"'), small: exibir('"pequeno"'), inc: calcular('i = i + 1'), f: end(),
    },
    edges: [['s', 'r'], ['r', 'init'], ['init', 'loop'], ['loop', 'inner', 'true'], ['loop', 'f', 'false'],
      ['inner', 'big', 'true'], ['inner', 'small', 'false'], ['big', 'inc'], ['small', 'inc'], ['inc', 'loop']],
  });
  assert.deepEqual(validate(d), []);
});

test('só pode existir um círculo de saída', () => {
  const d = build({
    nodes: { s: start(), r: receber('x'), d: decision('x > 1'), f1: end(), f2: end() },
    edges: [['s', 'r'], ['r', 'd'], ['d', 'f1', 'true'], ['d', 'f2', 'false']],
  });
  const issues = validate(d).filter((i) => i.code === 'MULTIPLE_END');
  assert.deepEqual(issues.map((i) => i.nodeId).sort(), ['f1', 'f2']);
  assert.equal(issues[0].severity, 'error');
  assert.match(issues[0].message, /Só pode existir um círculo de saída/);
});

test('falta de entrada e de saída só aparece ao executar', () => {
  assert.deepEqual(RUN_ONLY_CODES, ['NO_START', 'NO_END']);
  const issues = validate(createDiagram());
  assert.deepEqual(issues.map((i) => i.code).sort(), ['NO_END', 'NO_START']);
  assert.deepEqual(boardIssues(issues), []);
  assert.equal(hasErrors(issues), true);
});

test('boardIssues mantém os outros erros', () => {
  const d = build({ nodes: { s: start(), f1: end(), f2: end() }, edges: [['s', 'f1']] });
  assert.ok(boardIssues(validate(d)).some((i) => i.code === 'MULTIPLE_END'));
});
