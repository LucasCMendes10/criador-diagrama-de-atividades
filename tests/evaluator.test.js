import { test } from 'node:test';
import assert from 'node:assert/strict';
import { evaluate, evaluateCondition } from '../src/lang/evaluator.js';
import { parseExpression, parseCondition } from '../src/lang/parser.js';

// Monta o ambiente: números viram number, strings viram text.
function env(vars = {}) {
  const map = new Map();
  for (const [name, value] of Object.entries(vars)) {
    map.set(name, typeof value === 'number' ? { type: 'number', value } : { type: 'text', value });
  }
  return map;
}

const calc = (src, vars) => evaluate(parseExpression(src), env(vars));
const check = (src, vars) => evaluateCondition(parseCondition(src), env(vars));
const throwsCode = (fn, code, extra = {}) => assert.throws(fn, (err) => {
  assert.equal(err.code, code);
  for (const [k, v] of Object.entries(extra)) assert.equal(err[k], v);
  return true;
});

test('aritmética respeita precedência', () => {
  assert.deepEqual(calc('(n1 + n2) / 2', { n1: 7, n2: 8 }), { type: 'number', value: 7.5 });
  assert.deepEqual(calc('n1 + n2 / 2', { n1: 7, n2: 8 }), { type: 'number', value: 11 });
});

test('resto com decimais e menos unário', () => {
  assert.deepEqual(calc('7.5 % 2'), { type: 'number', value: 1.5 });
  assert.deepEqual(calc('-a', { a: 1 }), { type: 'number', value: -1 });
});

test('+ com texto concatena', () => {
  assert.deepEqual(calc('"a" + 1'), { type: 'text', value: 'a1' });
  assert.deepEqual(calc('nome + " Silva"', { nome: 'Ana' }), { type: 'text', value: 'Ana Silva' });
});

test('concatenação usa o número formatado', () => {
  assert.deepEqual(calc('"x=" + (0.1 + 0.2)'), { type: 'text', value: 'x=0.3' });
});

test('outros operadores com texto dão erro de tipos', () => {
  throwsCode(() => calc('nome - 1', { nome: 'Ana' }), 'TYPE_MISMATCH');
  throwsCode(() => calc('-nome', { nome: 'Ana' }), 'TYPE_MISMATCH');
  throwsCode(() => calc('nome * 2', { nome: 'Ana' }), 'TYPE_MISMATCH');
});

test('divisão e resto por zero', () => {
  throwsCode(() => calc('a / 0', { a: 1 }), 'DIVISION_BY_ZERO');
  throwsCode(() => calc('a % 0', { a: 1 }), 'DIVISION_BY_ZERO');
});

test('variável não definida', () => {
  throwsCode(() => calc('x + 1'), 'UNDEFINED_VARIABLE', { variable: 'x' });
});

test('condição com e', () => {
  const src = 'idade < 18 e responsavel >= 1';
  assert.equal(check(src, { idade: 15, responsavel: 1 }), true);
  assert.equal(check(src, { idade: 15, responsavel: 0 }), false);
  assert.equal(check(src, { idade: 20, responsavel: 1 }), false);
});

test('condição com ou', () => {
  assert.equal(check('a < 1 ou b > 2', { a: 5, b: 3 }), true);
  assert.equal(check('a < 1 ou b > 2', { a: 5, b: 0 }), false);
});

test('todos os operadores de comparação', () => {
  const v = { a: 5 };
  assert.equal(check('a = 5', v), true);
  assert.equal(check('a == 5', v), true);
  assert.equal(check('a != 5', v), false);
  assert.equal(check('a < 5', v), false);
  assert.equal(check('a <= 5', v), true);
  assert.equal(check('a > 4', v), true);
  assert.equal(check('a >= 6', v), false);
});

test('texto com texto pode ser comparado', () => {
  assert.equal(check('nome = "Ana"', { nome: 'Ana' }), true);
  assert.equal(check('nome < "Bruno"', { nome: 'Ana' }), true);
});

test('comparar número com texto é erro de tipos', () => {
  throwsCode(() => check('idade = "18"', { idade: 18 }), 'TYPE_MISMATCH');
  throwsCode(() => check('nome < 18', { nome: 'Ana' }), 'TYPE_MISMATCH');
});

test('texto com vírgula decimal ganha dica no erro de tipos', () => {
  assert.throws(() => check('nota > 3', { nota: '3,5' }), (err) => {
    assert.equal(err.code, 'TYPE_MISMATCH');
    assert.match(err.message, /use 3\.5/);
    return true;
  });
});

test('curto-circuito não avalia o lado que não precisa', () => {
  assert.equal(check('a > 5 e x = 1', { a: 1 }), false);
  assert.equal(check('a = 1 ou x = 1', { a: 1 }), true);
});

test('comparação de números usa o mesmo arredondamento do exibir', () => {
  assert.equal(check('0.1 + 0.2 = 0.3'), true);
  assert.equal(check('preco * 1.1 == 110', { preco: 100 }), true);
  assert.equal(check('0.1 + 0.2 > 0.3'), false);
  assert.equal(check('1 < 1.0000001'), true);
});
