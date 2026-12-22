import { test } from 'node:test';
import assert from 'node:assert/strict';
import { inferInput, formatValue } from '../src/lang/values.js';
import { LangError } from '../src/lang/errors.js';

const num = (value) => ({ type: 'number', value });
const text = (value) => ({ type: 'text', value });

test('inferInput: inteiros e decimais com ponto viram número', () => {
  assert.deepEqual(inferInput('15'), num(15));
  assert.deepEqual(inferInput(' 3.5 '), num(3.5));
  assert.deepEqual(inferInput('-2.25'), num(-2.25));
});

test('inferInput: vírgula decimal não é número (só ponto)', () => {
  assert.deepEqual(inferInput('3,5'), text('3,5'));
});

test('inferInput: o resto vira texto', () => {
  assert.deepEqual(inferInput('Ana'), text('Ana'));
  assert.deepEqual(inferInput('  '), text(''));
  assert.deepEqual(inferInput('1e3'), text('1e3'));
  assert.deepEqual(inferInput('12abc'), text('12abc'));
});

test('formatValue: números sem lixo de ponto flutuante', () => {
  assert.equal(formatValue(num(0.1 + 0.2)), '0.3');
  assert.equal(formatValue(num(10 / 3)), '3.3333333333');
  assert.equal(formatValue(num(7)), '7');
  assert.equal(formatValue(num(-0.5)), '-0.5');
});

test('formatValue: texto sai como está', () => {
  assert.equal(formatValue(text('Olá')), 'Olá');
});

test('LangError carrega código e campos extras', () => {
  const err = new LangError('TYPE_MISMATCH', 'msg', { nodeId: 'n1' });
  assert.ok(err instanceof Error);
  assert.equal(err.code, 'TYPE_MISMATCH');
  assert.equal(err.nodeId, 'n1');
  assert.equal(err.message, 'msg');
});

test('inputProblem: vírgula decimal é recusada com dica', async () => {
  const { inputProblem } = await import('../src/lang/values.js');
  assert.match(inputProblem('7,5'), /use ponto: 7\.5/i);
  assert.match(inputProblem(' -3,25 '), /-3\.25/);
  assert.equal(inputProblem('7.5'), null);
  assert.equal(inputProblem('Ana'), null);
  assert.equal(inputProblem('a,b'), null);
});

test('askProblem recusa resposta vazia', async () => {
  const { askProblem } = await import('../src/lang/values.js');
  assert.equal(askProblem(''), 'Digite um valor para continuar');
  assert.equal(askProblem('   '), 'Digite um valor para continuar');
  assert.match(askProblem('3,5'), /use ponto/);
  assert.equal(askProblem('3'), null);
  assert.equal(askProblem('Ana'), null);
});
