#!/usr/bin/env node
// Confere um .html da ferramenta com o código da própria ferramenta: problemas do diagrama e
// resultado de cada cenário de teste, aba por aba.
// Uso: node verificar.mjs ARQUIVO.html
// Saída: 0 = sem erros e todos os cenários passaram; 1 = há erro ou cenário que não passa;
//        2 = arquivo que não dá para ler como projeto da ferramenta.
import { readFileSync } from 'node:fs';
import { validate, runScenario, readProjectHtml } from './engine.mjs';

const path = process.argv[2];
if (!path) {
  console.error('Uso: node verificar.mjs ARQUIVO.html');
  process.exit(2);
}

let project;
try {
  project = readProjectHtml(readFileSync(path, 'utf8'));
} catch (err) {
  console.log(`${path}: ${err.message}`);
  process.exit(2);
}

const ICON = { pass: '✓', fail: '✗', loop: '∞', error: '⚠' };
let ok = true;
for (const tab of project.tabs) {
  console.log(`Aba: ${tab.name}`);
  const byId = new Map(tab.nodes.map((n) => [n.id, n]));
  const where = (id) => {
    const n = byId.get(id);
    if (!n) return '';
    const text = n.type === 'action' ? `${n.verb ?? ''} ${n.text ?? ''}`.trim() : n.type === 'decision' ? n.condition ?? '' : n.type;
    return ` [${n.id}: ${text}]`;
  };
  const issues = validate(tab);
  for (const issue of issues) {
    if (issue.severity === 'error') ok = false;
    console.log(`  ${issue.severity === 'error' ? 'erro' : 'aviso'}: ${issue.message}${where(issue.nodeId)}`);
  }
  if (issues.some((i) => i.severity === 'error')) {
    console.log('  (cenários não executados: corrija os erros primeiro)');
    continue;
  }
  if (tab.scenarios.length === 0) console.log('  (nenhum cenário)');
  for (const scenario of tab.scenarios) {
    const result = runScenario(tab, scenario);
    if (result.status !== 'pass') ok = false;
    let detail = '';
    if (result.status === 'fail') detail = ` — ${result.mismatches.join('; ')}`;
    if (result.status === 'loop') detail = ' — laço infinito';
    if (result.status === 'error') detail = ` — ${result.error.message}${where(result.error.nodeId)}`;
    const shown = result.outputs.slice(0, 12).map((o) => `'${o}'`);
    if (result.outputs.length > 12) shown.push(`… mais ${result.outputs.length - 12}`);
    const saiu = result.outputs.length ? ` (saiu: ${shown.join(', ')})` : '';
    console.log(`  ${ICON[result.status]} ${scenario.name}${detail}${result.status === 'pass' ? '' : saiu}`);
  }
}
console.log(ok ? 'Tudo certo: sem erros e todos os cenários passaram.' : 'Há problemas: corrija e confira de novo.');
process.exit(ok ? 0 : 1);
