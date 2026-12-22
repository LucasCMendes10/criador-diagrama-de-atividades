// Gera os arquivos derivados do plugin (plugin/skills/criar-exercicio):
// - scripts/engine.mjs: o código da ferramenta (linguagem, modelo, validação, execução) num módulo só;
// - modelo/ferramenta.html: o build da ferramenta, onde o projeto é embutido;
// - dist/*.zip: o plugin e a skill para enviar no app do Claude.
// Uso: node build.mjs && node scripts/build-plugin.mjs   (--so-engine: só o engine.mjs)
import { writeFileSync, mkdirSync, copyFileSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { ORDER, read, exists, stripModule } from '../build.mjs';

const root = fileURLToPath(new URL('..', import.meta.url));
const skill = `${root}plugin/skills/criar-exercicio/`;
const ENGINE_DIRS = ['lang/', 'model/', 'engine/'];

function buildEngine() {
  const modules = ORDER.filter((p) => ENGINE_DIRS.some((dir) => p.startsWith(dir)) && exists(p))
    .map((p) => stripModule(read(p), p));
  const js = `// Gerado por scripts/build-plugin.mjs a partir de src/ — não edite à mão.
${modules.join('\n')}

// Lê o projeto embutido num HTML da ferramenta.
const PROJECT_DATA = /<script id="diagram-data" type="application\\/json">([\\s\\S]*?)<\\/script>/;
function readProjectHtml(html) {
  const match = PROJECT_DATA.exec(String(html));
  if (!match || match[1].trim() === 'null') throw new Error('Este arquivo não é um projeto desta ferramenta');
  return deserializeProject(match[1]);
}

export { validate, hasErrors, runScenario, deserializeProject, serializeProject, readProjectHtml };
`;
  mkdirSync(`${skill}scripts`, { recursive: true });
  writeFileSync(`${skill}scripts/engine.mjs`, js);
  console.log(`plugin/skills/criar-exercicio/scripts/engine.mjs (${modules.length} módulos)`);
}

function copyTemplate() {
  mkdirSync(`${skill}modelo`, { recursive: true });
  copyFileSync(`${root}dist/diagrama-de-atividades.html`, `${skill}modelo/ferramenta.html`);
  console.log('plugin/skills/criar-exercicio/modelo/ferramenta.html');
}

function zips() {
  const pluginZip = `${root}dist/plugin-diagrama-de-atividades.zip`;
  const skillZip = `${root}dist/skill-criar-exercicio.zip`;
  rmSync(pluginZip, { force: true });
  rmSync(skillZip, { force: true });
  execFileSync('zip', ['-qr', pluginZip, '.', '-x', '*.pyc', '*/__pycache__/*'], { cwd: `${root}plugin` });
  execFileSync('zip', ['-qr', skillZip, 'criar-exercicio', '-x', '*.pyc', '*/__pycache__/*'], { cwd: `${root}plugin/skills` });
  console.log('dist/plugin-diagrama-de-atividades.zip\ndist/skill-criar-exercicio.zip');
}

buildEngine();
if (!process.argv.includes('--so-engine')) {
  copyTemplate();
  zips();
}
