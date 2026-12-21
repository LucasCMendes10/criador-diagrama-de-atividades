import { serializeProject, deserializeProject } from '../model/project.js';
import { showToast } from './toast.js';

const DATA_SCRIPT = /(<script id="diagram-data" type="application\/json">)[\s\S]*?(<\/script>)/;
const AUTOSAVE_PREFIX = 'diagrama-atividades:';

// Coloca o JSON do diagrama no bloco de dados do HTML. "<" vira \u003c para o texto
// do aluno nunca fechar a tag <script> antes da hora.
export function embedDiagramJson(templateHtml, json) {
  const safe = json.replace(/</g, '\\u003c');
  return templateHtml.replace(DATA_SCRIPT, (_, open, close) => open + safe + close);
}

// Hash curto (FNV-1a) para saber de qual diagrama embutido um autosave veio.
export function textHash(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

// Escolhe o diagrama inicial. Com diagrama embutido, o autosave só vale se foi feito
// a partir desse mesmo conteúdo embutido (outro exercício pode ter o mesmo id).
// Sem embutido, vale o autosave mais recente; null se não houver nada.
export function pickInitialDiagram(embedded, embeddedHash, entries) {
  if (embedded) {
    const own = entries
      .filter((e) => e.base === embeddedHash && e.diagram.id === embedded.id)
      .sort((a, b) => b.savedAt - a.savedAt)[0];
    return own ? own.diagram : embedded;
  }
  const latest = [...entries].sort((a, b) => b.savedAt - a.savedAt)[0];
  return latest ? latest.diagram : null;
}

function embeddedText() {
  const text = document.getElementById('diagram-data')?.textContent.trim();
  return text && text !== 'null' ? text : null;
}

export function readEmbeddedDiagram() {
  const text = embeddedText();
  if (!text) return null;
  try {
    return deserializeProject(text);
  } catch {
    return null;
  }
}

function readAutosaves() {
  const entries = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key?.startsWith(AUTOSAVE_PREFIX)) continue;
      try {
        const entry = JSON.parse(localStorage.getItem(key));
        if (entry && typeof entry.json === 'string') {
          entries.push({ savedAt: entry.savedAt ?? 0, base: entry.base ?? null, diagram: deserializeProject(entry.json) });
        }
      } catch {
        // entrada corrompida: ignora
      }
    }
  } catch {
    // localStorage indisponível (ex.: modo privado): segue sem autosave.
  }
  return entries;
}

// Diagrama inicial e o hash do conteúdo embutido (base para os próximos autosaves).
export function loadInitialDiagram(fallback) {
  const text = embeddedText();
  const embedded = readEmbeddedDiagram();
  const base = embedded ? textHash(text) : null;
  const diagram = pickInitialDiagram(embedded, base, readAutosaves()) ?? fallback();
  return { diagram, base };
}

export function installAutosave(store, base = null) {
  let timer = null;
  const save = () => {
    try {
      const d = store.project;
      localStorage.setItem(AUTOSAVE_PREFIX + d.id, JSON.stringify({ savedAt: Date.now(), base, json: serializeProject(d) }));
    } catch {
      // sem espaço ou sem permissão: o aluno ainda pode exportar.
    }
  };
  store.subscribe((reason) => {
    if (!['diagram', 'project', 'tab', 'replace'].includes(reason)) return;
    clearTimeout(timer);
    timer = setTimeout(save, 500);
  });
  window.addEventListener('beforeunload', save);
}

function download(filename, blob) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function exportHtml(store, template) {
  const html = embedDiagramJson(template, serializeProject(store.project));
  download('diagrama.html', new Blob([html], { type: 'text/html' }));
  showToast('HTML exportado: abra o arquivo para editar e executar');
}

export function exportJson(store) {
  download('diagrama.json', new Blob([serializeProject(store.project)], { type: 'application/json' }));
  showToast('JSON exportado');
}

export function exportPng(canvas) {
  const { svg, width, height } = canvas.toSvgString();
  const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
  const img = new Image();
  img.onload = () => {
    const scale = 2;
    const c = document.createElement('canvas');
    c.width = Math.ceil(width * scale);
    c.height = Math.ceil(height * scale);
    const ctx = c.getContext('2d');
    ctx.scale(scale, scale);
    ctx.drawImage(img, 0, 0, width, height);
    URL.revokeObjectURL(url);
    c.toBlob((blob) => {
      download('diagrama.png', blob);
      showToast('Imagem PNG exportada');
    }, 'image/png');
  };
  img.onerror = () => {
    URL.revokeObjectURL(url);
    showToast('Não foi possível gerar a imagem');
  };
  img.src = url;
}

// PDF pela impressão do navegador ("Salvar como PDF"), só com o diagrama em fundo claro.
export function exportPdf(canvas) {
  const area = document.createElement('div');
  area.className = 'print-area';
  area.innerHTML = canvas.toSvgString({ theme: 'paper' }).svg;
  document.body.append(area);
  const cleanup = () => {
    area.remove();
    window.removeEventListener('afterprint', cleanup);
  };
  window.addEventListener('afterprint', cleanup);
  window.print();
  setTimeout(cleanup, 1000);
}

export function importJsonFile(file, store) {
  file.text().then((text) => {
    try {
      store.replace(deserializeProject(text));
      showToast('Diagrama importado');
    } catch (err) {
      showToast(err.message);
    }
  });
}

// Botões da barra superior: Novo, Importar e o menu Exportar.
export function installFileActions(container, { store, canvas, template, newDiagram }) {
  container.innerHTML = `
    <button type="button" class="btn" id="file-new">Novo diagrama</button>
    <button type="button" class="btn" id="file-import">Importar JSON</button>
    <input type="file" id="file-import-input" accept=".json,application/json" hidden>
    <button type="button" class="btn btn-primary" id="file-export" aria-haspopup="true" aria-expanded="false">Exportar</button>
    <div class="menu" id="file-menu" role="menu" hidden>
      <button type="button" role="menuitem" data-export="html">HTML (editável, com animação)</button>
      <button type="button" role="menuitem" data-export="png">Imagem PNG</button>
      <button type="button" role="menuitem" data-export="pdf">PDF (pela impressão)</button>
      <button type="button" role="menuitem" data-export="json">JSON do diagrama</button>
    </div>`;

  const newBtn = container.querySelector('#file-new');
  let confirmTimer = null;
  newBtn.addEventListener('click', () => {
    if (store.mode !== 'edit') return;
    if (!newBtn.dataset.confirm) {
      newBtn.dataset.confirm = '1';
      newBtn.textContent = 'Clique de novo para apagar o atual';
      confirmTimer = setTimeout(() => { delete newBtn.dataset.confirm; newBtn.textContent = 'Novo diagrama'; }, 3000);
      return;
    }
    clearTimeout(confirmTimer);
    delete newBtn.dataset.confirm;
    newBtn.textContent = 'Novo diagrama';
    store.replace(newDiagram());
  });

  const fileInput = container.querySelector('#file-import-input');
  container.querySelector('#file-import').addEventListener('click', () => fileInput.click());
  fileInput.addEventListener('change', () => {
    if (fileInput.files[0]) importJsonFile(fileInput.files[0], store);
    fileInput.value = '';
  });

  const exportBtn = container.querySelector('#file-export');
  const menu = container.querySelector('#file-menu');
  const setMenu = (open) => {
    menu.hidden = !open;
    exportBtn.setAttribute('aria-expanded', String(open));
  };
  exportBtn.addEventListener('click', () => setMenu(menu.hidden));
  document.addEventListener('pointerdown', (ev) => {
    if (!container.contains(ev.target)) setMenu(false);
  });
  menu.addEventListener('click', (ev) => {
    const kind = ev.target.closest('[data-export]')?.dataset.export;
    if (!kind) return;
    setMenu(false);
    if (kind === 'html') exportHtml(store, template);
    if (kind === 'png') exportPng(canvas);
    if (kind === 'pdf') exportPdf(canvas);
    if (kind === 'json') exportJson(store);
  });
}
