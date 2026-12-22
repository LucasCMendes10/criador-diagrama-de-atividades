import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sanitizeTree, safeUrl, cleanStyle, isPlainishHtml } from '../src/rule/sanitize.js';

// Árvore no formato do DOM, sem navegador.
const txt = (s) => ({ nodeType: 3, nodeValue: s });
const el = (tag, attrs = {}, ...children) => ({
  nodeType: 1,
  tagName: tag.toUpperCase(),
  attributes: Object.entries(attrs).map(([name, value]) => ({ name, value })),
  childNodes: children.map((c) => (typeof c === 'string' ? txt(c) : c)),
});
const frag = (...children) => ({ nodeType: 11, childNodes: children.map((c) => (typeof c === 'string' ? txt(c) : c)) });

test('mantém formatação permitida', () => {
  const tree = frag(el('h2', {}, 'Título'), el('p', {}, el('strong', {}, 'a'), ' ', el('em', {}, 'b')),
    el('ul', {}, el('li', {}, 'x')), el('table', {}, el('tr', {}, el('td', { colspan: '2' }, 'c'))));
  assert.equal(sanitizeTree(tree),
    '<h2>Título</h2><p><strong>a</strong> <em>b</em></p><ul><li>x</li></ul><table><tr><td colspan="2">c</td></tr></table>');
});

test('remove script com conteúdo', () => {
  assert.equal(sanitizeTree(frag('a', el('script', {}, 'alert(1)'), 'b', el('style', {}, 'p{}'), el('iframe', { src: 'x' }))), 'ab');
});

test('remove onerror e javascript:', () => {
  assert.equal(sanitizeTree(frag(el('img', { src: 'https://a.com/x.png', onerror: 'alert(1)' }))), '<img src="https://a.com/x.png">');
  assert.equal(sanitizeTree(frag(el('a', { href: 'javascript:alert(1)', onclick: 'x' }, 'oi'))), '<a target="_blank" rel="noopener noreferrer">oi</a>');
});

test('image data svg é recusada', () => {
  assert.equal(sanitizeTree(frag(el('img', { src: 'data:image/svg+xml;base64,AAA' }))), '<img>');
  assert.equal(sanitizeTree(frag(el('img', { src: 'data:image/png;base64,AAA', alt: 'fig' }))), '<img src="data:image/png;base64,AAA" alt="fig">');
});

test('style perigoso é limpo', () => {
  assert.equal(cleanStyle('color:red;background:url(x)'), 'color: red');
  assert.equal(cleanStyle('background-color: url(javascript:x)'), '');
  assert.equal(cleanStyle('color: expression(alert(1))'), '');
  assert.equal(cleanStyle('position:fixed; text-align: center'), 'text-align: center');
  assert.equal(sanitizeTree(frag(el('span', { style: 'color:red;position:absolute' }, 'x'))), '<span style="color: red">x</span>');
  assert.equal(sanitizeTree(frag(el('span', { style: 'position:absolute' }, 'x'))), '<span>x</span>');
});

test('font-size só com unidade permitida', () => {
  assert.equal(cleanStyle('font-size: 18px'), 'font-size: 18px');
  assert.equal(cleanStyle('font-size: 1.2em'), 'font-size: 1.2em');
  assert.equal(cleanStyle('font-size: 120%'), 'font-size: 120%');
  assert.equal(cleanStyle('font-size: large'), '');
});

test('etiqueta desconhecida some e o texto fica', () => {
  assert.equal(sanitizeTree(frag(el('custom', {}, 'oi'), el('font', { color: 'red' }, '!'))), 'oi!');
});

test('texto e atributos são escapados', () => {
  assert.equal(sanitizeTree(frag('a < b & "c"')), 'a &lt; b &amp; "c"');
  assert.equal(sanitizeTree(frag(el('img', { src: 'https://a.com/"x', alt: '"><b>' }))), '<img src="https://a.com/&quot;x" alt="&quot;&gt;&lt;b&gt;">');
});

test('links ganham target e rel', () => {
  assert.equal(sanitizeTree(frag(el('a', { href: 'https://a.com', target: '_self' }, 'x'))), '<a href="https://a.com" target="_blank" rel="noopener noreferrer">x</a>');
});

test('safeUrl recusa javascript com espaços e maiúsculas', () => {
  assert.equal(safeUrl(' JaVa\tscript:alert(1)', 'link'), null);
  assert.equal(safeUrl('\u0001javascript:x', 'link'), null);
  assert.equal(safeUrl('mailto:a@b.com', 'link'), 'mailto:a@b.com');
  assert.equal(safeUrl('http://a.com', 'image'), null);
  assert.equal(safeUrl('https://a.com/x.png', 'image'), 'https://a.com/x.png');
  assert.equal(safeUrl('/relativo', 'link'), null);
});

test('comentários somem', () => {
  assert.equal(sanitizeTree(frag({ nodeType: 8, nodeValue: '<script>' }, 'x')), 'x');
});

test('isPlainishHtml verdadeiro para div/span com estilo e falso com strong', () => {
  assert.equal(isPlainishHtml(frag(el('meta', { charset: 'utf-8' }), el('div', { style: 'color:#ccc' }, el('span', {}, '**x**'), el('br')))), true);
  assert.equal(isPlainishHtml(frag(el('p', {}, el('strong', {}, 'x')))), false);
});

test('formatHtmlSource põe cada bloco numa linha', async () => {
  const { formatHtmlSource } = await import('../src/rule/sanitize.js');
  assert.equal(formatHtmlSource('<p>a <strong>b</strong></p><ul><li>x</li><li>y</li></ul><h2>T</h2>'),
    '<p>a <strong>b</strong></p>\n<ul>\n<li>x</li>\n<li>y</li>\n</ul>\n<h2>T</h2>');
  assert.equal(formatHtmlSource('<table><tr><td>1</td></tr></table>'), '<table>\n<tr>\n<td>1</td>\n</tr>\n</table>');
  assert.equal(formatHtmlSource(''), '');
  assert.equal(formatHtmlSource('<p>a</p>\n<p>b</p>'), '<p>a</p>\n<p>b</p>');
});
