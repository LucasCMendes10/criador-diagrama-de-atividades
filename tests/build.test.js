import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const root = fileURLToPath(new URL('..', import.meta.url));

test('build gera um único HTML com JS válido e bloco de dados', () => {
  execFileSync(process.execPath, ['build.mjs'], { cwd: root });
  const html = readFileSync(new URL('../dist/diagrama-de-atividades.html', import.meta.url), 'utf8');
  assert.match(html, /^<!DOCTYPE html>/);
  assert.match(html, /<script id="diagram-data" type="application\/json">null<\/script>/);
  assert.ok(!html.includes('/*__CSS__*/'));
  assert.ok(!html.includes('/*__JS__*/'));

  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  assert.equal(scripts.length, 1);
  const js = scripts[0];
  assert.doesNotMatch(js, /^\s*import\s/m);
  assert.doesNotMatch(js, /^\s*export\s/m);
  assert.doesNotThrow(() => new vm.Script(js));
});
