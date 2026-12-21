import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  embedProjectJson, readProjectFromHtml, safeFileName, textHash, pickInitialProject,
} from '../src/ui/export.js';
import { createProject, serializeProject } from '../src/model/project.js';

const TEMPLATE = '<!DOCTYPE html><html><body><div>app</div>'
  + '<script id="diagram-data" type="application/json">null</script>'
  + '<script>console.log("app")</script></body></html>';
const NOT_PROJECT = 'Este arquivo não é um projeto desta ferramenta';

const extract = (html) => /<script id="diagram-data" type="application\/json">([\s\S]*?)<\/script>/.exec(html)[1];

test('embedProjectJson escapa </script> do texto do aluno', () => {
  const p = createProject();
  p.tabs[0].nodes.push({ id: 'n9', type: 'action', x: 0, y: 0, verb: 'exibir', text: '"</script><b>"' });
  const html = embedProjectJson(TEMPLATE, serializeProject(p));
  assert.equal(html.match(/id="diagram-data"/g).length, 1);
  assert.ok(!html.includes('</script><b>'));
  assert.deepEqual(JSON.parse(extract(html)), p);
  assert.ok(html.includes('<script>console.log("app")</script>'));
});

test('embedProjectJson de novo substitui o conteúdo anterior', () => {
  const first = embedProjectJson(TEMPLATE, JSON.stringify({ a: 1 }));
  const second = embedProjectJson(first, JSON.stringify({ b: '$& $1' }));
  assert.equal(second.match(/id="diagram-data"/g).length, 1);
  assert.deepEqual(JSON.parse(extract(second)), { b: '$& $1' });
});

test('readProjectFromHtml devolve o projeto embutido', () => {
  const p = createProject();
  const html = embedProjectJson(TEMPLATE, serializeProject(p));
  assert.deepEqual(readProjectFromHtml(html), p);
});

test('readProjectFromHtml recusa o que não é projeto desta ferramenta', () => {
  const v1 = embedProjectJson(TEMPLATE, JSON.stringify({ version: 1, nodes: [], edges: [] }));
  for (const html of ['<html><body>oi</body></html>', TEMPLATE, v1, '{"version":2}']) {
    assert.throws(() => readProjectFromHtml(html), { message: NOT_PROJECT });
  }
});

test('safeFileName troca caracteres proibidos', () => {
  assert.equal(safeFileName('Ex 1/2: média?', 'png'), 'Ex 1-2- média-.png');
  assert.equal(safeFileName('   ', 'svg'), 'diagrama.svg');
  assert.equal(safeFileName('a\\b*c"d<e>f|g', 'html'), 'a-b-c-d-e-f-g.html');
});

test('autosave só substitui o projeto embutido se veio dele mesmo', () => {
  const embedded = { id: 'x', tabs: ['embutido'] };
  const hash = textHash('{"id":"x"}');
  assert.equal(typeof hash, 'string');
  assert.notEqual(hash, textHash('{"id":"y"}'));
  const saved = { savedAt: 5, base: hash, project: { id: 'x', tabs: ['salvo'] } };
  const other = { savedAt: 9, base: 'outro', project: { id: 'x', tabs: ['de outro exercício'] } };
  assert.equal(pickInitialProject(embedded, hash, [saved]), saved.project);
  assert.equal(pickInitialProject(embedded, hash, [other]), embedded);
  assert.equal(pickInitialProject(null, null, [saved, other]), other.project);
  assert.equal(pickInitialProject(null, null, []), null);
});
