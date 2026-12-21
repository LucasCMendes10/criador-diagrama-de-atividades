import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseExpression, parseCondition, parseAction, collectVariables, isValidVariableName,
} from '../src/lang/parser.js';

const parseErr = (fn, includes) => assert.throws(fn, (err) => {
  assert.equal(err.code, 'PARSE');
  if (includes) assert.match(err.message, new RegExp(includes));
  return true;
});

test('expressão: precedência do JS (divisão antes da soma)', () => {
  const ast = parseExpression('nota1 + nota2 / 2');
  assert.equal(ast.kind, 'bin');
  assert.equal(ast.op, '+');
  assert.equal(ast.right.kind, 'bin');
  assert.equal(ast.right.op, '/');
});

test('expressão: parênteses mudam a precedência', () => {
  const ast = parseExpression('(nota1 + nota2) / 2');
  assert.equal(ast.op, '/');
  assert.equal(ast.left.op, '+');
});

test('expressão: menos unário', () => {
  const ast = parseExpression('-x * 2');
  assert.equal(ast.op, '*');
  assert.equal(ast.left.kind, 'neg');
  assert.deepEqual(ast.left.operand, { kind: 'var', name: 'x' });
});

test('expressão: literais de texto com aspas duplas ou simples', () => {
  const ast = parseExpression('"Olá, " + nome');
  assert.deepEqual(ast.left, { kind: 'text', value: 'Olá, ' });
  assert.deepEqual(parseExpression("'oi'"), { kind: 'text', value: 'oi' });
});

test('expressão: decimais com ponto', () => {
  assert.deepEqual(parseExpression('0.5'), { kind: 'num', value: 0.5 });
});

test('expressão: vírgula decimal dá erro com dica de usar ponto', () => {
  parseErr(() => parseExpression('nota * 0,5'), 'use ponto');
});

test('nomes: acento é recusado com explicação', () => {
  parseErr(() => parseExpression('média + 1'), 'sem acento');
  parseErr(() => parseAction('receber', 'situação'), 'sem acento');
});

test('nomes: não podem começar com número', () => {
  parseErr(() => parseAction('receber', '1nota'), 'não pode começar com número');
  assert.deepEqual(parseAction('receber', 'nota_1'), { verb: 'receber', variable: 'nota_1' });
});

test('isValidVariableName', () => {
  assert.equal(isValidVariableName('nota_1'), true);
  assert.equal(isValidVariableName('_x'), true);
  assert.equal(isValidVariableName('1x'), false);
  assert.equal(isValidVariableName('média'), false);
  assert.equal(isValidVariableName('e'), false);
  assert.equal(isValidVariableName('ou'), false);
});

test('expressão: comparação não é permitida fora de condição', () => {
  parseErr(() => parseExpression('a < 3'));
});

test('expressão: sintaxe incompleta', () => {
  parseErr(() => parseExpression('a +'));
  parseErr(() => parseExpression('(a'));
  parseErr(() => parseExpression('"abc'));
  parseErr(() => parseExpression(''));
});

test('condição: = e == comparam igualdade', () => {
  assert.equal(parseCondition('idade = 18').op, '==');
  assert.equal(parseCondition('idade == 18').op, '==');
  assert.equal(parseCondition('idade != 18').op, '!=');
});

test('condição: e liga comparações', () => {
  const c = parseCondition('idade < 18 e responsavel >= 1');
  assert.equal(c.kind, 'and');
  assert.equal(c.left.op, '<');
  assert.equal(c.right.op, '>=');
});

test('condição: e tem precedência sobre ou', () => {
  const c = parseCondition('a < 1 ou b > 2 e c = 3');
  assert.equal(c.kind, 'or');
  assert.equal(c.right.kind, 'and');
});

test('condição: parênteses agrupam condições', () => {
  const c = parseCondition('(a < 1 ou b > 2) e c = 3');
  assert.equal(c.kind, 'and');
  assert.equal(c.left.kind, 'or');
});

test('condição: parênteses de expressão dentro de comparação', () => {
  const c = parseCondition('(a + b) / 2 >= 7');
  assert.equal(c.kind, 'compare');
  assert.equal(c.left.op, '/');
});

test('condição: cada lado pode ser expressão', () => {
  const c = parseCondition('a + b > c');
  assert.equal(c.kind, 'compare');
  assert.equal(c.left.op, '+');
});

test('condição: precisa ser comparação', () => {
  parseErr(() => parseCondition('ativo'));
  parseErr(() => parseCondition('a < b < c'));
  parseErr(() => parseCondition('a < 1 e'));
});

test('ação receber', () => {
  assert.deepEqual(parseAction('receber', ' idade '), { verb: 'receber', variable: 'idade' });
  parseErr(() => parseAction('receber', 'e'));
  parseErr(() => parseAction('receber', ''));
  parseErr(() => parseAction('receber', 'a b'));
});

test('ação calcular', () => {
  const a = parseAction('calcular', 'media = (n1 + n2) / 2');
  assert.equal(a.verb, 'calcular');
  assert.equal(a.variable, 'media');
  assert.equal(a.expr.op, '/');
  parseErr(() => parseAction('calcular', 'n1 * 2'), 'resultado não guardado');
  parseErr(() => parseAction('calcular', 'ou = 1'));
  parseErr(() => parseAction('calcular', 'x == 1'), 'resultado não guardado');
  parseErr(() => parseAction('calcular', 'x = '));
});

test('ação exibir', () => {
  const a = parseAction('exibir', '"Total: " + total');
  assert.equal(a.verb, 'exibir');
  assert.equal(a.expr.op, '+');
  parseErr(() => parseAction('exibir', ''));
});

test('verbo desconhecido', () => {
  parseErr(() => parseAction('pula', 'x'));
});

test('collectVariables', () => {
  assert.deepEqual(collectVariables(parseCondition('a < b e c = "x"')), new Set(['a', 'b', 'c']));
  assert.deepEqual(collectVariables(parseExpression('-(x + 1) * y')), new Set(['x', 'y']));
});

test('verbos antigos (não infinitivo) são recusados', () => {
  parseErr(() => parseAction('recebe', 'x'), 'Ação desconhecida');
  parseErr(() => parseAction('calcula', 'x = 1'), 'Ação desconhecida');
  parseErr(() => parseAction('exibe', '"a"'), 'Ação desconhecida');
});

test('verbo vazio lista os verbos no infinitivo', () => {
  parseErr(() => parseAction('', 'x'), 'receber, calcular ou exibir');
});
