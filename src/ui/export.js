import { serialize, deserialize } from '../model/diagram.js';
import { showToast } from './toast.js';

const DATA_SCRIPT = /(<script id="diagram-data" type="application\/json">)[\s\S]*?(<\/script>)/;
const AUTOSAVE_PREFIX = 'diagrama-atividades:';

// Coloca o JSON do diagrama no bloco de dados do HTML. "<" vira \u003c para o texto
// do aluno nunca fechar a tag <script> antes da hora.
export function embedDiagramJson(templateHtml, json) {
  const safe = json.replace(/</g, '\\u003c');
  return templateHtml.replace(DATA_SCRIPT, (_, open, close) => open + safe + close);
}

export function readEmbeddedDiagram() {
  const el = document.getElementById('diagram-data');
  const text = el?.textContent.trim();
  if (!text || text === 'null') return null;
  try {
    return deserialize(text);
  } catch {
    return null;
  }
}

function readAutosave(key) {
  try {
    const entry = JSON.parse(localStorage.getItem(key));
    return entry && typeof entry.json === 'string' ? { savedAt: entry.savedAt ?? 0, diagram: deserialize(entry.json) } : null;
  } catch {
    return null;
  }
}

// Diagrama inicial: o salvo automaticamente tem prioridade sobre o embutido de mesmo id
// (o embutido conta como mais antigo); sem embutido, o autosave mais recente.
export function loadInitialDiagram(fallback) {
  const embedded = readEmbeddedDiagram();
  try {
    if (embedded) {
      return readAutosave(AUTOSAVE_PREFIX + embedded.id)?.diagram ?? embedded;
    }
    let latest = null;
    for (let i = 0; i < localStorage.length; i++) {
      const key = localStorage.key(i);
      if (!key?.startsWith(AUTOSAVE_PREFIX)) continue;
      const entry = readAutosave(key);
      if (entry && (!latest || entry.savedAt > latest.savedAt)) latest = entry;
    }
    if (latest) return latest.diagram;
  } catch {
    // localStorage indisponível (ex.: modo privado): segue sem autosave.
  }
  return embedded ?? fallback();
}

export function installAutosave(store) {
  let timer = null;
  const save = () => {
    try {
      const d = store.get();
      localStorage.setItem(AUTOSAVE_PREFIX + d.id, JSON.stringify({ savedAt: Date.now(), json: serialize(d) }));
    } catch {
      // sem espaço ou sem permissão: o aluno ainda pode exportar.
    }
  };
  store.subscribe((reason) => {
    if (reason !== 'diagram' && reason !== 'replace') return;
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
  const html = embedDiagramJson(template, serialize(store.get()));
  download('diagrama.html', new Blob([html], { type: 'text/html' }));
  showToast('HTML exportado: abra o arquivo para editar e executar');
}

export function exportJson(store) {
  download('diagrama.json', new Blob([serialize(store.get())], { type: 'application/json' }));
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
      store.replace(deserialize(text));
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
