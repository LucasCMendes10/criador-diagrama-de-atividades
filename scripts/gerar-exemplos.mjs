// Gera dist/exemplos.html: o app com um projeto de exemplo embutido (várias abas e cenários).
// Uso: npm run build && node scripts/gerar-exemplos.mjs
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
const imp = (p) => import(resolve(root, p));
const { embedProjectJson } = await imp('src/ui/export.js');
const { deserializeProject, serializeProject } = await imp('src/model/project.js');
const { validate } = await imp('src/engine/validator.js');
const { runScenario } = await imp('src/engine/scenarios.js');

// Monta uma aba: nodes = [[id, tipo, x, y, extra]], edges = [[de, para, rótulo?]]
function tab(id, name, nodes, edges, scenarios = []) {
  return {
    id,
    name,
    nodes: nodes.map(([nid, type, x, y, extra = {}]) => ({ id: nid, type, x, y, ...extra })),
    edges: edges.map(([from, to, label], i) => ({ id: `e${i + 1}`, from, to, ...(label ? { label } : {}) })),
    scenarios: scenarios.map(([name, inputs, expectedOutputs, hideExpected = false], i) => ({
      id: `s${i + 1}`, name, inputs, expectedOutputs, hideExpected,
    })),
  };
}
const act = (verb, text) => ({ verb, text });
const cond = (condition) => ({ condition });

// Regra de negócio (enunciado) de cada aba, em HTML.
const RULES = {
  t1: '<p>Leia a <strong>idade</strong> de uma pessoa e mostre se ela é <em>menor de idade</em> ou <em>maior de idade</em>.</p><ul><li>Menos de 18 anos: <code>"menor de idade"</code></li><li>18 anos ou mais: <code>"maior de idade"</code></li></ul>',
  t2: '<p>Leia as <strong>três notas</strong> de um aluno e calcule a média.</p><ul><li>Média 7 ou mais: <code>"Aprovado com média "</code> seguido da média</li><li>Média menor que 7: <code>"Reprovado com média "</code> seguido da média</li></ul>',
  t3: '<p>Mostre os números de <strong>1 a 10</strong>, um de cada vez, usando um laço de repetição.</p>',
  t4: '<p>Leia um número <code>n</code> e mostre a <strong>tabuada</strong> dele de 1 a 10, no formato <code>3 x 1 = 3</code>.</p>',
  t5: '<p>Este fluxo deveria mostrar os números de <strong>0 a 4</strong>, mas nunca termina.</p><p><em>Encontre o erro e corrija o diagrama.</em></p>',
};

const tabs = [
  tab('t1', 'Maior de idade', [
    ['n1', 'start', 360, 60],
    ['n2', 'action', 360, 156, act('receber', 'idade')],
    ['n3', 'decision', 360, 276, cond('idade < 18')],
    ['n4', 'action', 144, 408, act('exibir', '"menor de idade"')],
    ['n5', 'action', 576, 408, act('exibir', '"maior de idade"')],
    ['n6', 'end', 360, 528],
  ], [['n1', 'n2'], ['n2', 'n3'], ['n3', 'n4', 'true'], ['n3', 'n5', 'false'], ['n4', 'n6'], ['n5', 'n6']], [
    ['Criança de 10 anos', { idade: '10' }, ['menor de idade']],
    ['Adulto de 30 anos', { idade: '30' }, ['maior de idade']],
    ['Exatamente 18 anos', { idade: '18' }, ['maior de idade'], true],
  ]),
  tab('t2', 'Média de 3 notas', [
    ['n1', 'start', 360, 60],
    ['n2', 'action', 360, 156, act('receber', 'nota1')],
    ['n3', 'action', 360, 252, act('receber', 'nota2')],
    ['n4', 'action', 360, 348, act('receber', 'nota3')],
    ['n5', 'action', 360, 444, act('calcular', 'media = (nota1 + nota2 + nota3) / 3')],
    ['n6', 'decision', 360, 564, cond('media >= 7')],
    ['n7', 'action', 144, 696, act('exibir', '"Aprovado com média " + media')],
    ['n8', 'action', 576, 696, act('exibir', '"Reprovado com média " + media')],
    ['n9', 'end', 360, 816],
  ], [['n1', 'n2'], ['n2', 'n3'], ['n3', 'n4'], ['n4', 'n5'], ['n5', 'n6'], ['n6', 'n7', 'true'], ['n6', 'n8', 'false'], ['n7', 'n9'], ['n8', 'n9']], [
    ['Aluno aprovado', { nota1: '8', nota2: '7', nota3: '9' }, ['Aprovado com média 8']],
    ['Aluno reprovado', { nota1: '5', nota2: '6', nota3: '4' }, ['Reprovado com média 5']],
    ['Média com decimais', { nota1: '7', nota2: '7.5', nota3: '6' }, ['Reprovado com média 6.8333333333'], true],
  ]),
  tab('t3', 'Contador de 1 a 10', [
    ['n1', 'start', 360, 60],
    ['n2', 'action', 360, 156, act('calcular', 'c = 0')],
    ['n3', 'decision', 360, 276, cond('c < 10')],
    ['n4', 'action', 360, 408, act('calcular', 'c = c + 1')],
    ['n5', 'action', 360, 516, act('exibir', 'c')],
    ['n6', 'end', 600, 276],
  ], [['n1', 'n2'], ['n2', 'n3'], ['n3', 'n4', 'true'], ['n3', 'n6', 'false'], ['n4', 'n5'], ['n5', 'n3']], [
    ['Conta até 10', {}, ['1', '2', '3', '4', '5', '6', '7', '8', '9', '10']],
  ]),
  tab('t4', 'Tabuada', [
    ['n1', 'start', 360, 60],
    ['n2', 'action', 360, 156, act('receber', 'n')],
    ['n3', 'action', 360, 252, act('calcular', 'i = 1')],
    ['n4', 'decision', 360, 372, cond('i <= 10')],
    ['n5', 'action', 360, 504, act('exibir', 'n + " x " + i + " = " + n * i')],
    ['n6', 'action', 360, 612, act('calcular', 'i = i + 1')],
    ['n7', 'end', 600, 372],
  ], [['n1', 'n2'], ['n2', 'n3'], ['n3', 'n4'], ['n4', 'n5', 'true'], ['n4', 'n7', 'false'], ['n5', 'n6'], ['n6', 'n4']], [
    ['Tabuada do 3', { n: '3' }, Array.from({ length: 10 }, (_, k) => `3 x ${k + 1} = ${3 * (k + 1)}`)],
  ]),
  tab('t5', 'Desafio: encontre o erro', [
    ['n1', 'start', 360, 60],
    ['n2', 'action', 360, 156, act('calcular', 'c = 0')],
    ['n3', 'decision', 360, 276, cond('c < 5')],
    ['n4', 'action', 360, 408, act('exibir', 'c')],
    ['n5', 'end', 600, 276],
  ], [['n1', 'n2'], ['n2', 'n3'], ['n3', 'n4', 'true'], ['n3', 'n5', 'false'], ['n4', 'n3']], [
    ['Deveria contar de 0 a 4', {}, ['0', '1', '2', '3', '4']],
  ]),
];

for (const t of tabs) t.rule = RULES[t.id] ?? '';

const project = deserializeProject(JSON.stringify({
  version: 2, id: 'exemplos-v2', settings: { showArrows: true, useForm: true }, activeTabId: 't1', tabs,
}));

for (const t of project.tabs) {
  const issues = validate(t).map((i) => `${i.severity}:${i.code}`);
  const results = t.scenarios.map((s) => `${s.name} → ${runScenario(t, s).status}`);
  console.log(`${t.name}\n  problemas: ${issues.join(', ') || 'nenhum'}\n  ${results.join('\n  ')}`);
}

const template = readFileSync(resolve(root, 'dist/diagrama-de-atividades.html'), 'utf8');
writeFileSync(resolve(root, 'dist/exemplos.html'), embedProjectJson(template, serializeProject(project)));
console.log('\ngerado: dist/exemplos.html');
