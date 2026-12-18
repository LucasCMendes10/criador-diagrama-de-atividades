import { test } from 'node:test';
import assert from 'node:assert/strict';
import { validate, hasErrors } from '../src/engine/validator.js';
import { nodeDefs, nodeUses, recebeVariables } from '../src/engine/analysis.js';
import {
  build, start, end, recebe, calcula, exibe, decision, idadeDiagram, contadorDiagram,
} from './helpers.js';

const codes = (issues) => issues.map((i) => `${i.code}${i.nodeId ? `@${i.nodeId}` : ''}`).sort();

test('análise: defs e uses por nó', () => {
  assert.deepEqual(nodeDefs(recebe('idade')), ['idade']);
  assert.deepEqual(nodeDefs(calcula('m = a + b')), ['m']);
  assert.deepEqual(nodeDefs(exibe('m')), []);
  assert.deepEqual(nodeDefs(calcula('a * 2')), []);
  assert.deepEqual(nodeUses(calcula('m = a + b')).sort(), ['a', 'b']);
  assert.deepEqual(nodeUses(exibe('"x" + m')), ['m']);
  assert.deepEqual(nodeUses(decision('a < b e c = 1')).sort(), ['a', 'b', 'c']);
  assert.deepEqual(nodeUses(recebe('idade')), []);
  assert.deepEqual(nodeUses(start()), []);
});

test('análise: recebeVariables na ordem, sem repetição, só válidos', () => {
  const d = build({
    nodes: { a: recebe('nome'), b: recebe('idade'), c: recebe('nome'), x: recebe('má') },
  });
  assert.deepEqual(recebeVariables(d), ['nome', 'idade']);
});

test('diagrama válido não tem problemas', () => {
  assert.deepEqual(validate(idadeDiagram()), []);
});

test('entrada e saída obrigatórias', () => {
  const semStart = build({ nodes: { a: exibe('"x"'), f: end() }, edges: [['a', 'f']] });
  assert.ok(codes(validate(semStart)).includes('NO_START'));
  const doisStarts = build({
    nodes: { s1: start(), s2: start(), a: exibe('"x"'), f: end() },
    edges: [['s1', 'a'], ['s2', 'a'], ['a', 'f']],
  });
  assert.deepEqual(codes(validate(doisStarts)), ['MULTIPLE_START@s1', 'MULTIPLE_START@s2']);
  const semEnd = build({ nodes: { s: start(), a: exibe('"x"') }, edges: [['s', 'a']] });
  assert.ok(codes(validate(semEnd)).includes('NO_END'));
});

test('elemento solto', () => {
  const d = idadeDiagram();
  d.nodes.push({ id: 'solto', type: 'action', verb: 'exibe', text: '"oi"', x: 0, y: 0 });
  assert.deepEqual(codes(validate(d)), ['ISOLATED@solto']);
});

test('texto inválido nas ações e condições', () => {
  const d = idadeDiagram();
  d.nodes.find((n) => n.id === 'menor').verb = 'calcula';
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
    nodes: { s: start(), a: exibe('"x"'), f: end() },
    edges: [['s', 'a']],
  });
  d.nodes.push({ id: 'g', type: 'end', x: 0, y: 0 });
  const issues = codes(validate(d));
  assert.ok(issues.includes('ACTION_NO_EXIT@a'));

  const semSaidas = build({
    nodes: { s: start(), r: recebe('x'), d: decision('x > 1'), f: end() },
    edges: [['s', 'r'], ['r', 'd']],
  });
  assert.ok(codes(validate(semSaidas)).includes('DECISION_NO_EXIT@d'));
});

test('losango com uma saída só é aviso, não bloqueia', () => {
  const d = idadeDiagram({ withFalse: false });
  // o ramo "maior" fica solto sem a linha false; remove para isolar o caso
  d.nodes = d.nodes.filter((n) => n.id !== 'maior' && n.id !== 'fimMaior');
  d.edges = d.edges.filter((e) => e.from !== 'maior');
  const issues = validate(d);
  assert.deepEqual(codes(issues), ['DECISION_ONE_BRANCH@d']);
  assert.equal(issues[0].severity, 'warning');
  assert.equal(hasErrors(issues), false);
});

test('ciclo sem saída é erro NO_PATH_TO_END', () => {
  const d = build({
    nodes: {
      s: start(), a: calcula('x = 1'), b: decision('x > 0'), f: end(), z: exibe('"nunca"'),
    },
    edges: [['s', 'a'], ['a', 'b'], ['b', 'a', 'true'], ['z', 'f']],
  });
  const issues = codes(validate(d));
  assert.ok(issues.includes('NO_PATH_TO_END@a'));
  assert.ok(issues.includes('NO_PATH_TO_END@b'));
});

test('recebe duplicado', () => {
  const d = build({
    nodes: { s: start(), r1: recebe('idade'), r2: recebe('idade'), f: end() },
    edges: [['s', 'r1'], ['r1', 'r2'], ['r2', 'f']],
  });
  const issues = codes(validate(d));
  assert.ok(issues.includes('DUPLICATE_RECEBE@r1'));
  assert.ok(issues.includes('DUPLICATE_RECEBE@r2'));
});

test('variável nunca definida é erro', () => {
  const d = build({
    nodes: { s: start(), a: exibe('total'), f: end() },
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
      s: start(), r: recebe('x'), d: decision('x > 1'),
      def: calcula('total = x * 2'), out: exibe('total'), f: end(),
    },
    edges: [['s', 'r'], ['r', 'd'], ['d', 'def', 'true'], ['d', 'out', 'false'], ['def', 'out'], ['out', 'f']],
  });
  const issues = validate(d);
  assert.deepEqual(codes(issues), ['MAYBE_UNDEFINED@out']);
  assert.equal(issues[0].severity, 'warning');
});

test('calcula que usa a própria variável antes de criá-la é erro', () => {
  const d = build({
    nodes: { s: start(), a: calcula('c = c + 1'), f: end() },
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
      s: start(), r: recebe('n'), init: calcula('i = 0'),
      loop: decision('i < 3'), inner: decision('n > 5'),
      big: exibe('"grande"'), small: exibe('"pequeno"'), inc: calcula('i = i + 1'), f: end(),
    },
    edges: [['s', 'r'], ['r', 'init'], ['init', 'loop'], ['loop', 'inner', 'true'], ['loop', 'f', 'false'],
      ['inner', 'big', 'true'], ['inner', 'small', 'false'], ['big', 'inc'], ['small', 'inc'], ['inc', 'loop']],
  });
  assert.deepEqual(validate(d), []);
});
