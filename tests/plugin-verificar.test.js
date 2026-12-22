import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { deserializeProject, serializeProject } from '../src/model/project.js';
import { embedProjectJson, readProjectFromHtml } from '../src/ui/export.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const verificar = join(root, 'plugin/skills/criar-exercicio/scripts/verificar.mjs');
const dir = mkdtempSync(join(tmpdir(), 'verificar-'));
let template;
let exemplos;

before(() => {
  execFileSync(process.execPath, ['build.mjs'], { cwd: root });
  execFileSync(process.execPath, ['scripts/gerar-exemplos.mjs'], { cwd: root });
  execFileSync(process.execPath, ['scripts/build-plugin.mjs', '--so-engine'], { cwd: root });
  template = readFileSync(join(root, 'dist/diagrama-de-atividades.html'), 'utf8');
  exemplos = readProjectFromHtml(readFileSync(join(root, 'dist/exemplos.html'), 'utf8'));
});

function arquivo(nome, project) {
  const path = join(dir, nome);
  writeFileSync(path, embedProjectJson(template, serializeProject(project)));
  return path;
}

const rodar = (path) => spawnSync(process.execPath, [verificar, path], { encoding: 'utf8' });

test('verificar aprova um projeto correto', () => {
  const p = deserializeProject(serializeProject(exemplos));
  p.tabs = p.tabs.filter((t) => !t.name.startsWith('Desafio'));
  const r = rodar(arquivo('certo.html', p));
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /Aba: Maior de idade/);
  assert.match(r.stdout, /✓ Criança de 10 anos/);
});

test('verificar acusa cenário que falha e laço infinito', () => {
  const p = deserializeProject(serializeProject(exemplos));
  p.tabs[0].scenarios[0].expectedOutputs = ['resposta errada'];
  const r = rodar(arquivo('errado.html', p));
  assert.equal(r.status, 1);
  assert.match(r.stdout, /✗ Criança de 10 anos/);
  assert.match(r.stdout, /∞ Deveria contar de 0 a 4/);
  assert.match(r.stdout, /aviso: /);
});

test('verificar acusa erro do validador', () => {
  const p = deserializeProject(serializeProject(exemplos));
  p.tabs = [p.tabs[0]];
  p.tabs[0].nodes.find((n) => n.type === 'decision').condition = 'idade <';
  const r = rodar(arquivo('invalido.html', p));
  assert.equal(r.status, 1);
  assert.match(r.stdout, /erro: /);
});

test('verificar recusa arquivo que não é da ferramenta', () => {
  const path = join(dir, 'outro.html');
  writeFileSync(path, '<html><body>oi</body></html>');
  const r = rodar(path);
  assert.equal(r.status, 2);
  assert.match(r.stdout + r.stderr, /não é um projeto/);
});
