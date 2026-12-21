import { test } from 'node:test';
import assert from 'node:assert/strict';
import { embedDiagramJson } from '../src/ui/export.js';

const TEMPLATE = '<!DOCTYPE html><html><body><div>app</div>'
  + '<script id="diagram-data" type="application/json">null</script>'
  + '<script>console.log("app")</script></body></html>';

const extract = (html) => {
  const m = /<script id="diagram-data" type="application\/json">([\s\S]*?)<\/script>/.exec(html);
  return m[1];
};

test('embute o JSON escapando </script> do texto do aluno', () => {
  const data = { version: 1, nodes: [{ id: 'n1', type: 'action', verb: 'exibir', text: '"</script><b>"' }] };
  const html = embedDiagramJson(TEMPLATE, JSON.stringify(data));
  assert.equal(html.match(/id="diagram-data"/g).length, 1);
  assert.ok(!html.includes('</script><b>'));
  assert.deepEqual(JSON.parse(extract(html)), data);
  assert.ok(html.includes('<script>console.log("app")</script>'));
});

test('embutir de novo substitui o conteúdo anterior', () => {
  const first = embedDiagramJson(TEMPLATE, JSON.stringify({ a: 1 }));
  const second = embedDiagramJson(first, JSON.stringify({ b: '$& $1' }));
  assert.equal(second.match(/id="diagram-data"/g).length, 1);
  assert.deepEqual(JSON.parse(extract(second)), { b: '$& $1' });
});

test('autosave só substitui o diagrama embutido se veio dele mesmo', async () => {
  const { pickInitialDiagram, textHash } = await import('../src/ui/export.js');
  const embedded = { id: 'x', nodes: ['embutido'] };
  const hash = textHash('{"id":"x"}');
  assert.equal(typeof hash, 'string');
  assert.notEqual(hash, textHash('{"id":"y"}'));
  const saved = { savedAt: 5, base: hash, diagram: { id: 'x', nodes: ['salvo'] } };
  const other = { savedAt: 9, base: 'outro', diagram: { id: 'x', nodes: ['de outro exercício'] } };
  assert.equal(pickInitialDiagram(embedded, hash, [saved]), saved.diagram);
  assert.equal(pickInitialDiagram(embedded, hash, [other]), embedded);
  assert.equal(pickInitialDiagram(null, null, [saved, other]), other.diagram);
  assert.equal(pickInitialDiagram(null, null, []), null);
});
