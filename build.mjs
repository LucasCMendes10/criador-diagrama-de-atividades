// Junta os módulos de src/ num único HTML: dist/diagrama-de-atividades.html.
// Regras (ver plano): imports em uma linha, exports só na declaração,
// nomes de nível superior únicos entre os arquivos.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

export const ORDER = [
  'lang/errors.js',
  'lang/values.js',
  'lang/lexer.js',
  'lang/parser.js',
  'lang/evaluator.js',
  'model/diagram.js',
  'model/project.js',
  'rule/markdown.js',
  'rule/sanitize.js',
  'engine/analysis.js',
  'engine/validator.js',
  'engine/loops.js',
  'engine/interpreter.js',
  'engine/scenarios.js',
  'ui/geometry.js',
  'ui/selection.js',
  'ui/toast.js',
  'ui/store.js',
  'ui/canvas.js',
  'ui/connect.js',
  'ui/clipboard.js',
  'ui/context-menu.js',
  'ui/element-dialog.js',
  'ui/runner.js',
  'ui/scenarios-panel.js',
  'ui/tabs-bar.js',
  'ui/layout.js',
  'ui/rule-panel.js',
  'ui/export.js',
  'ui/app.js',
];

export const read = (path) => readFileSync(new URL(`./src/${path}`, import.meta.url), 'utf8');
export const exists = (path) => {
  try { read(path); return true; } catch { return false; }
};

export function stripModule(source, path) {
  const lines = source.split('\n').filter((line) => !/^import\s.*\sfrom\s.*;\s*$/.test(line));
  const body = lines.join('\n').replace(/^export\s+(?=(async\s+)?(function|const|let|class)\b)/gm, '');
  if (/^\s*(import|export)\s/m.test(body)) {
    throw new Error(`${path}: import/export fora do formato suportado pelo build`);
  }
  return `// --- ${path} ---\n${body}`;
}

export function build() {
  const modules = ORDER.filter(exists).map((path) => stripModule(read(path), path));
  const js = `(() => {\n'use strict';\n${modules.join('\n')}\n})();`.replace(/<\/script/gi, '<\\/script');
  const css = read('ui/styles.css');
  const template = read('ui/template.html');

  const html = template
    .replace('/*__CSS__*/', () => css)
    .replace('/*__JS__*/', () => js);

  mkdirSync(new URL('./dist/', import.meta.url), { recursive: true });
  writeFileSync(new URL('./dist/diagrama-de-atividades.html', import.meta.url), html);
  console.log(`dist/diagrama-de-atividades.html (${Math.round(html.length / 1024)} KB, ${modules.length} módulos)`);
}

// Executado direto (node build.mjs): gera o HTML. Importado (build do plugin): só exporta as peças.
if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) build();
