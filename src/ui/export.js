import { serializeProject, deserializeProject, subsetProject, mergeTabs } from '../model/project.js';
import { showToast, confirmingButton } from './toast.js';

const DATA_SCRIPT = /(<script id="diagram-data" type="application\/json">)([\s\S]*?)(<\/script>)/;
const AUTOSAVE_PREFIX = 'diagrama-atividades:';
const NOT_A_PROJECT_FILE = 'Este arquivo não é um projeto desta ferramenta';

// ---- Funções puras (testadas em Node) ----

// Coloca o JSON do projeto no bloco de dados do HTML. "<" vira \u003c para o texto
// do aluno nunca fechar a tag <script> antes da hora.
export function embedProjectJson(templateHtml, json) {
  const safe = json.replace(/</g, '\\u003c');
  return templateHtml.replace(DATA_SCRIPT, (_, open, _old, close) => open + safe + close);
}

// Lê o projeto embutido num HTML salvo por esta ferramenta.
export function readProjectFromHtml(html) {
  const match = DATA_SCRIPT.exec(String(html));
  if (!match || match[2].trim() === 'null') throw new Error(NOT_A_PROJECT_FILE);
  return deserializeProject(match[2]);
}

export function safeFileName(name, ext) {
  const clean = String(name ?? '').replace(/[/\\:*?"<>|]/g, '-').trim();
  return `${clean || 'diagrama'}.${ext}`;
}

// Hash curto (FNV-1a) para saber de qual projeto embutido um autosave veio.
export function textHash(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return (h >>> 0).toString(36);
}

// Projeto inicial. Com projeto embutido, o autosave só vale se foi feito a partir desse
// mesmo conteúdo embutido; sem embutido, vale o autosave mais recente; null se não houver.
export function pickInitialProject(embedded, embeddedHash, entries) {
  if (embedded) {
    const own = entries
      .filter((e) => e.base === embeddedHash && e.project.id === embedded.id)
      .sort((a, b) => b.savedAt - a.savedAt)[0];
    return own ? own.project : embedded;
  }
  const latest = [...entries].sort((a, b) => b.savedAt - a.savedAt)[0];
  return latest ? latest.project : null;
}

// ---- Navegador: carregar e salvar automaticamente ----

function embeddedText() {
  const text = document.getElementById('diagram-data')?.textContent.trim();
  return text && text !== 'null' ? text : null;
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
          entries.push({ savedAt: entry.savedAt ?? 0, base: entry.base ?? null, project: deserializeProject(entry.json) });
        }
      } catch {
        // entrada corrompida ou de outra versão: ignora
      }
    }
  } catch {
    // localStorage indisponível (ex.: modo privado): segue sem autosave.
  }
  return entries;
}

// Projeto inicial e o hash do conteúdo embutido (base para os próximos autosaves).
export function loadInitialProject(fallback) {
  const text = embeddedText();
  let embedded = null;
  try {
    embedded = text ? deserializeProject(text) : null;
  } catch {
    embedded = null;
  }
  const base = embedded ? textHash(text) : null;
  return { project: pickInitialProject(embedded, base, readAutosaves()) ?? fallback(), base };
}

export function installAutosave(store, base = null) {
  let timer = null;
  const save = () => {
    try {
      const p = store.project;
      localStorage.setItem(AUTOSAVE_PREFIX + p.id, JSON.stringify({ savedAt: Date.now(), base, json: serializeProject(p) }));
    } catch {
      // sem espaço ou sem permissão: o aluno ainda pode salvar o projeto.
    }
  };
  store.subscribe((reason) => {
    if (!['diagram', 'project', 'tab', 'replace', 'history'].includes(reason)) return;
    clearTimeout(timer);
    timer = setTimeout(save, 500);
  });
  window.addEventListener('beforeunload', save);
}

// ---- Navegador: arquivos ----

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

const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function projectHtml(template, project) {
  return new Blob([embedProjectJson(template, serializeProject(project))], { type: 'text/html' });
}

// ---- Salvar no mesmo arquivo (File System Access API: Chrome/Edge) ----

const PICKER_TYPES = [{ description: 'Projeto de diagrama de atividades', accept: { 'text/html': ['.html'] } }];
const isAbort = (err) => err?.name === 'AbortError';

async function canWrite(handle) {
  if (!handle.queryPermission) return true;
  if ((await handle.queryPermission({ mode: 'readwrite' })) === 'granted') return true;
  return (await handle.requestPermission({ mode: 'readwrite' })) === 'granted';
}

// Grava no arquivo aberto. Sem arquivo, pergunta onde salvar (uma vez); sem o recurso
// no navegador, baixa um arquivo novo.
export async function saveProject(store, template) {
  const html = embedProjectJson(template, serializeProject(store.project));
  let handle = store.fileHandle;
  if (!handle && !window.showSaveFilePicker) {
    download('projeto.html', new Blob([html], { type: 'text/html' }));
    showToast('Este navegador não permite gravar no mesmo arquivo; o projeto foi baixado como um arquivo novo');
    return;
  }
  try {
    if (!handle) handle = await window.showSaveFilePicker({ suggestedName: 'projeto.html', types: PICKER_TYPES });
    if (!(await canWrite(handle))) {
      store.setFileHandle(null);
      showToast('Sem permissão para gravar no arquivo; use Salvar de novo para escolher outro');
      return;
    }
    const writable = await handle.createWritable();
    await writable.write(html);
    await writable.close();
    store.setFileHandle(handle);
    showToast(`Salvo em ${handle.name}`);
  } catch (err) {
    if (isAbort(err)) return;
    showToast(`Não foi possível salvar: ${err.message}`);
  }
}

// Abre pela janela do navegador, guardando o arquivo para os próximos "Salvar".
async function openProjectWithPicker(store, fallbackInput) {
  if (!window.showOpenFilePicker) { fallbackInput.click(); return; }
  let handle;
  try {
    [handle] = await window.showOpenFilePicker({ types: PICKER_TYPES });
  } catch (err) {
    if (!isAbort(err)) showToast(NOT_A_PROJECT_FILE);
    return;
  }
  try {
    const project = readProjectFromHtml(await (await handle.getFile()).text());
    store.replace(project, { fileHandle: handle });
    showToast('Projeto aberto');
  } catch {
    showToast(NOT_A_PROJECT_FILE);
  }
}

function pngBlob({ svg, width, height }) {
  return new Promise((resolve, reject) => {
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
      c.toBlob(resolve, 'image/png');
    };
    img.onerror = () => { URL.revokeObjectURL(url); reject(new Error('Não foi possível gerar a imagem')); };
    img.src = url;
  });
}

export async function exportTabs(store, template, canvas, tabIds, format, { studentMode = false } = {}) {
  const tabs = store.project.tabs.filter((t) => tabIds.includes(t.id));
  if (tabs.length === 0) return;
  if (format === 'html') {
    const name = tabs.length === 1 ? safeFileName(tabs[0].name, 'html') : 'projeto.html';
    download(name, projectHtml(template, subsetProject(store.project, tabIds, { studentMode })));
    showToast(studentMode || store.settings.studentMode ? 'HTML exportado em modo aluno' : 'HTML exportado');
    return;
  }
  try {
    for (const tab of tabs) {
      const drawing = canvas.renderTabSvg(tab, store.settings);
      const blob = format === 'svg'
        ? new Blob([drawing.svg], { type: 'image/svg+xml' })
        : await pngBlob(drawing);
      download(safeFileName(tab.name, format), blob);
      await pause(300);
    }
    showToast(tabs.length === 1 ? `${format.toUpperCase()} exportado` : `${tabs.length} arquivos ${format.toUpperCase()} exportados`);
  } catch (err) {
    showToast(err.message);
  }
}

function escapeText(value) {
  return String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
}

export function openExportDialog(store, template, canvas) {
  const dialog = document.createElement('dialog');
  dialog.className = 'export-dialog';
  dialog.innerHTML = `
    <form method="dialog">
      <h2>Exportar</h2>
      <fieldset>
        <legend>Abas</legend>
        <label class="check select-all"><input type="checkbox" name="all"> Selecionar todas</label>
        ${store.project.tabs.map((t) => `
          <label class="check"><input type="checkbox" name="tab" value="${escapeText(t.id)}"
            ${t.id === store.project.activeTabId ? 'checked' : ''}> ${escapeText(t.name)}</label>`).join('')}
      </fieldset>
      <fieldset>
        <legend>Formato</legend>
        <label class="check"><input type="radio" name="format" value="html" checked> HTML (editável, com animação)</label>
        <label class="check"><input type="radio" name="format" value="svg"> SVG (só o desenho, um arquivo por aba)</label>
        <label class="check"><input type="radio" name="format" value="png"> PNG (só o desenho, um arquivo por aba)</label>
      </fieldset>
      <label class="check export-student" id="export-student"><input type="checkbox" name="student"
        ${store.settings.studentMode ? 'checked disabled' : ''}> Modo aluno: regra de negócio e cenários só para leitura</label>
      <div class="row">
        <button type="submit" class="btn btn-primary" value="export">Exportar</button>
        <button type="submit" class="btn" value="cancel">Cancelar</button>
      </div>
    </form>`;
  document.body.append(dialog);
  const exportBtn = dialog.querySelector('button[value="export"]');
  const selected = () => [...dialog.querySelectorAll('input[name="tab"]:checked')].map((i) => i.value);
  const tabBoxes = [...dialog.querySelectorAll('input[name="tab"]')];
  const allBox = dialog.querySelector('input[name="all"]');
  const sync = () => {
    const count = selected().length;
    exportBtn.disabled = count === 0;
    allBox.checked = count === tabBoxes.length;
    allBox.indeterminate = count > 0 && count < tabBoxes.length;
  };
  allBox.addEventListener('change', () => {
    for (const box of tabBoxes) box.checked = allBox.checked;
  });
  const studentRow = dialog.querySelector('#export-student');
  const syncStudent = () => {
    studentRow.hidden = dialog.querySelector('input[name="format"]:checked').value !== 'html';
  };
  dialog.addEventListener('change', () => { sync(); syncStudent(); });
  syncStudent();
  dialog.addEventListener('close', () => {
    const ids = selected();
    const format = dialog.querySelector('input[name="format"]:checked').value;
    const studentMode = dialog.querySelector('input[name="student"]').checked;
    const go = dialog.returnValue === 'export';
    dialog.remove();
    if (go) exportTabs(store, template, canvas, ids, format, { studentMode });
  });
  sync();
  dialog.showModal();
}

function readFileProject(file) {
  return file.text().then(readProjectFromHtml);
}

export function openProjectFile(file, store) {
  readFileProject(file)
    .then((project) => { store.replace(project, { fileHandle: null }); showToast('Projeto aberto'); })
    .catch(() => showToast(NOT_A_PROJECT_FILE));
}

export function bringTabsFile(file, store) {
  readFileProject(file)
    .then((other) => {
      if (other.settings.studentMode) {
        showToast('Este arquivo é um exercício em modo aluno; as abas dele não podem ser trazidas');
        return;
      }
      let count = 0;
      store.updateProject((p) => { count = mergeTabs(p, other); });
      showToast(count === 1 ? '1 aba trazida' : `${count} abas trazidas`);
    })
    .catch(() => showToast(NOT_A_PROJECT_FILE));
}

// Botões da barra superior.
export function installFileActions(container, { store, canvas, template, newProject }) {
  container.innerHTML = `
    <div class="file-menu">
      <button type="button" class="btn file-menu-btn" id="file-menu-btn" aria-haspopup="menu" aria-expanded="false"
        aria-controls="file-menu-list">Arquivo <span aria-hidden="true">▾</span></button>
      <div class="file-menu-list" id="file-menu-list" role="menu" hidden>
        <button type="button" role="menuitem" id="file-save"><span>Salvar projeto</span><kbd>Ctrl+S</kbd></button>
        <button type="button" role="menuitem" id="file-new">Novo projeto</button>
        <button type="button" role="menuitem" id="file-open">Abrir projeto</button>
        <button type="button" role="menuitem" id="file-bring">Trazer abas</button>
      </div>
    </div>
    <input type="file" id="file-open-input" accept=".html,text/html" hidden>
    <input type="file" id="file-bring-input" accept=".html,text/html" hidden>
    <button type="button" class="btn" id="file-export">Exportar</button>`;

  // Menu Arquivo: abre ao clicar ou ao passar o mouse; não fecha com uma confirmação pendente.
  const menuBox = container.querySelector('.file-menu');
  const menuBtn = container.querySelector('#file-menu-btn');
  const menuList = container.querySelector('#file-menu-list');
  const pending = () => Boolean(menuList.querySelector('[data-confirm]'));
  const setMenu = (open) => {
    menuList.hidden = !open;
    menuBtn.setAttribute('aria-expanded', String(open));
  };
  const closeMenu = (force = false) => { if (force || !pending()) setMenu(false); };
  menuBtn.addEventListener('click', () => setMenu(menuList.hidden));
  menuBox.addEventListener('mouseenter', () => setMenu(true));
  menuBox.addEventListener('mouseleave', () => closeMenu());
  document.addEventListener('pointerdown', (ev) => { if (!menuBox.contains(ev.target)) closeMenu(true); });
  menuBox.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape') { closeMenu(true); menuBtn.focus(); }
  });
  const afterChoice = (fn) => () => { closeMenu(true); fn(); };

  const editing = () => store.mode === 'edit';
  const openInput = container.querySelector('#file-open-input');
  const bringInput = container.querySelector('#file-bring-input');

  confirmingButton(container.querySelector('#file-new'), 'Novo projeto', 'Clique de novo para apagar o atual',
    afterChoice(() => { if (editing()) store.replace(newProject(), { fileHandle: null }); }));
  confirmingButton(container.querySelector('#file-open'), 'Abrir projeto', 'Clique de novo para substituir o atual',
    afterChoice(() => { if (editing()) openProjectWithPicker(store, openInput); }));
  container.querySelector('#file-bring').addEventListener('click', afterChoice(() => {
    if (editing() && !store.settings.studentMode) bringInput.click();
  }));
  // Modo aluno: trazer abas misturaria exercícios; fica desligado.
  const bringBtn = container.querySelector('#file-bring');
  const syncBring = () => {
    bringBtn.disabled = Boolean(store.settings.studentMode);
    bringBtn.title = bringBtn.disabled ? 'Indisponível no modo aluno' : '';
  };
  store.subscribe((reason) => { if (reason === 'replace' || reason === 'history') syncBring(); });
  syncBring();
  openInput.addEventListener('change', () => {
    if (openInput.files[0]) openProjectFile(openInput.files[0], store);
    openInput.value = '';
  });
  bringInput.addEventListener('change', () => {
    if (bringInput.files[0]) bringTabsFile(bringInput.files[0], store);
    bringInput.value = '';
  });
  container.querySelector('#file-save').addEventListener('click', afterChoice(() => saveProject(store, template)));
  // Ctrl+S salva o projeto (no lugar do "salvar página" do navegador), até dentro de campos.
  document.addEventListener('keydown', (ev) => {
    if (!(ev.ctrlKey || ev.metaKey) || ev.altKey || ev.shiftKey || ev.key.toLowerCase() !== 's') return;
    ev.preventDefault();
    saveProject(store, template);
  });
  container.querySelector('#file-export').addEventListener('click', () => openExportDialog(store, template, canvas));
}
