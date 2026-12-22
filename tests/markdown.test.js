import { test } from 'node:test';
import assert from 'node:assert/strict';
import { markdownToHtml, looksLikeMarkdown } from '../src/rule/markdown.js';

test('título e parágrafo', () => {
  assert.equal(markdownToHtml('# Média\n\nCalcule a média'), '<h1>Média</h1><p>Calcule a média</p>');
  assert.equal(markdownToHtml('### Sub'), '<h3>Sub</h3>');
});

test('negrito, itálico e código inline', () => {
  assert.equal(markdownToHtml('**forte** e *leve* e _leve_ e `x = 1`'),
    '<p><strong>forte</strong> e <em>leve</em> e <em>leve</em> e <code>x = 1</code></p>');
});

test('lista com - e numerada', () => {
  assert.equal(markdownToHtml('- um\n- dois'), '<ul><li>um</li><li>dois</li></ul>');
  assert.equal(markdownToHtml('* um'), '<ul><li>um</li></ul>');
  assert.equal(markdownToHtml('1. um\n2. dois'), '<ol><li>um</li><li>dois</li></ol>');
});

test('citação', () => {
  assert.equal(markdownToHtml('> atenção\n> aqui'), '<blockquote>atenção<br>aqui</blockquote>');
});

test('bloco de código não aplica marcas', () => {
  assert.equal(markdownToHtml('```\n**x**\n```'), '<pre><code>**x**</code></pre>');
});

test('código inline não aplica marcas', () => {
  assert.equal(markdownToHtml('`**x**`'), '<p><code>**x**</code></p>');
});

test('link', () => {
  assert.equal(markdownToHtml('veja [aqui](https://exemplo.com)'), '<p>veja <a href="https://exemplo.com">aqui</a></p>');
});

test('texto com < é escapado', () => {
  assert.equal(markdownToHtml('a < b'), '<p>a &lt; b</p>');
  assert.equal(markdownToHtml('[x](https://a.com/"onmouseover=1)'), '<p><a href="https://a.com/&quot;onmouseover=1">x</a></p>');
});

test('quebra simples vira br e blocos se separam', () => {
  assert.equal(markdownToHtml('linha 1\nlinha 2\n\n- item\n\nfim'), '<p>linha 1<br>linha 2</p><ul><li>item</li></ul><p>fim</p>');
});

test('looksLikeMarkdown', () => {
  assert.equal(looksLikeMarkdown('**x**'), true);
  assert.equal(looksLikeMarkdown('- item'), true);
  assert.equal(looksLikeMarkdown('# Título'), true);
  assert.equal(looksLikeMarkdown('veja [aqui](https://a.com)'), true);
  assert.equal(looksLikeMarkdown('idade maior que 18'), false);
  assert.equal(looksLikeMarkdown('2 * 3 = 6'), false);
});
