import { test, before } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync, execFileSync } from 'node:child_process';
import { readFileSync, readdirSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readProjectFromHtml } from '../src/ui/export.js';

const root = fileURLToPath(new URL('..', import.meta.url));
const skill = join(root, 'plugin/skills/criar-exercicio');
const dir = mkdtempSync(join(tmpdir(), 'ponta-'));

before(() => {
  execFileSync(process.execPath, ['build.mjs'], { cwd: root });
  execFileSync(process.execPath, ['scripts/build-plugin.mjs', '--so-engine'], { cwd: root });
});

function montarEVerificar(arquivo) {
  const m = spawnSync('python3', [join(skill, 'scripts/montar.py'), join(skill, 'exemplos', arquivo),
    '--saida', dir, '--nome', arquivo.replace('.json', '.html'),
    '--modelo', join(root, 'dist/diagrama-de-atividades.html')], { encoding: 'utf8' });
  assert.equal(m.status, 0, m.stdout + m.stderr);
  const html = join(dir, arquivo.replace('.json', '.html'));
  const v = spawnSync(process.execPath, [join(skill, 'scripts/verificar.mjs'), html], { encoding: 'utf8' });
  return { html, v };
}

const exemplos = readdirSync(join(skill, 'exemplos')).filter((f) => f.endsWith('.json'));

test('há exemplos, incluindo o de encontrar o erro e a tabuada completa', () => {
  assert.ok(exemplos.includes('encontre-o-erro.json'));
  assert.ok(exemplos.includes('tabuada-completa.json'));
  assert.ok(exemplos.length >= 6);
});

for (const arquivo of exemplos.filter((f) => f !== 'encontre-o-erro.json')) {
  test(`exemplo ${arquivo}: monta, passa na conferência e abre na ferramenta`, () => {
    const { html, v } = montarEVerificar(arquivo);
    assert.equal(v.status, 0, v.stdout);
    assert.doesNotMatch(v.stdout, /aviso:/);
    const project = readProjectFromHtml(readFileSync(html, 'utf8'));
    assert.ok(project.tabs[0].rule.length > 0);
    assert.ok(project.tabs[0].scenarios.length > 0);
  });
}

test('exemplo encontre-o-erro: a conferência acusa o laço infinito', () => {
  const { v } = montarEVerificar('encontre-o-erro.json');
  assert.equal(v.status, 1);
  assert.match(v.stdout, /∞/);
});
