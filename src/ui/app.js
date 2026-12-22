import { addNode } from '../model/diagram.js';
import { createProject } from '../model/project.js';
import { createStore } from './store.js';
import { showToast } from './toast.js';
import { createCanvas } from './canvas.js';
import { createInspector } from './inspector.js';
import { installConnect } from './connect.js';
import { createClipboard } from './clipboard.js';
import { installContextMenu } from './context-menu.js';
import { createRunner } from './runner.js';
import { createScenariosPanel } from './scenarios-panel.js';
import { createTabsBar } from './tabs-bar.js';
import { loadInitialProject, installAutosave, installFileActions } from './export.js';
import { boardIssues } from '../engine/validator.js';

// Cópia da página antes de qualquer mudança no DOM: base da exportação em HTML.
const PAGE_TEMPLATE = `<!DOCTYPE html>\n${document.documentElement.outerHTML}`;

export function selectTab(name) {
  document.querySelectorAll('.tab').forEach((tab) => {
    tab.setAttribute('aria-selected', String(tab.dataset.tab === name));
  });
  document.querySelectorAll('.panel').forEach((panel) => {
    panel.hidden = panel.dataset.panel !== name;
  });
}

// Mensagem do quadro: nada quando está tudo certo; com problemas, uma caixa maior.
// Falta de entrada/saída não aparece aqui (só ao executar).
function renderIssuesSummary(store) {
  const box = document.getElementById('issues-summary');
  const issues = boardIssues(store.issues);
  if (store.mode !== 'edit' || issues.length === 0) { box.replaceChildren(); return; }
  const errors = issues.filter((i) => i.severity === 'error').length;
  const warnings = issues.filter((i) => i.severity === 'warning').length;
  const parts = [];
  if (errors) parts.push(`${errors} ${errors === 1 ? 'erro' : 'erros'}`);
  if (warnings) parts.push(`${warnings} ${warnings === 1 ? 'aviso' : 'avisos'}`);
  const card = document.createElement('div');
  card.className = `issue-card ${errors ? 'error' : 'warning'}`;
  const title = document.createElement('strong');
  title.textContent = `${parts.join(' e ')} no diagrama`;
  card.append(title);
  for (const issue of issues.filter((i) => !i.nodeId)) {
    const p = document.createElement('p');
    p.textContent = issue.message;
    card.append(p);
  }
  const hint = document.createElement('p');
  hint.textContent = 'Clique nos elementos marcados para ver o que corrigir.';
  card.append(hint);
  box.replaceChildren(card);
}

function installHistory(store) {
  const undoBtn = document.getElementById('btn-undo');
  const redoBtn = document.getElementById('btn-redo');
  const sync = () => {
    undoBtn.disabled = !store.canUndo || store.mode !== 'edit';
    redoBtn.disabled = !store.canRedo || store.mode !== 'edit';
  };
  undoBtn.addEventListener('click', () => store.undo());
  redoBtn.addEventListener('click', () => store.redo());
  document.addEventListener('keydown', (ev) => {
    if (!(ev.ctrlKey || ev.metaKey) || ev.altKey) return;
    // Dentro de um campo de texto vale o desfazer do próprio campo; com uma janela aberta, nada.
    if (ev.target.closest?.('textarea, [contenteditable], input:not([type=checkbox]):not([type=radio]):not([type=range]):not([type=button]):not([type=submit])')) return;
    if (document.querySelector('dialog[open]')) return;
    const key = ev.key.toLowerCase();
    if (key === 'z' && !ev.shiftKey) { ev.preventDefault(); store.undo(); }
    if (key === 'y') { ev.preventDefault(); store.redo(); }
  });
  store.subscribe(sync);
  sync();
}

function main() {
  const initial = loadInitialProject(createProject);
  const store = createStore(initial.project);
  installAutosave(store, initial.base);
  installHistory(store);
  const canvas = createCanvas(document.getElementById('board'), store);
  installConnect(canvas, store);
  const clipboard = createClipboard(store, canvas);
  installContextMenu(canvas, store, clipboard);
  createInspector(document.getElementById('panel-element'), store);
  const runner = createRunner(document.getElementById('panel-run'), canvas, store, { selectTab });
  createScenariosPanel(document.getElementById('panel-scenarios'), store, runner, { selectTab });
  createTabsBar(document.getElementById('sheet-tabs'), store);
  installFileActions(document.getElementById('file-actions'), {
    store, canvas, template: PAGE_TEMPLATE, newProject: createProject,
  });

  let offset = 0;
  document.querySelectorAll('[data-add]').forEach((btn) => {
    btn.addEventListener('click', () => {
      if (store.mode !== 'edit') return;
      if (btn.dataset.add === 'end' && store.get().nodes.some((n) => n.type === 'end')) {
        showToast('Só pode existir um círculo de saída; ligue todos os caminhos a ele');
        return;
      }
      const c = canvas.centerOfView();
      offset = (offset + 24) % 120;
      let node;
      store.update((d) => {
        node = addNode(d, btn.dataset.add, {
          x: Math.round((c.x + offset) / 12) * 12,
          y: Math.round((c.y + offset) / 12) * 12,
        });
      });
      store.setSelection({ nodeId: node.id });
      selectTab('element');
    });
  });

  const arrows = document.getElementById('toggle-arrows');
  arrows.checked = store.settings.showArrows;
  arrows.addEventListener('change', () => store.updateProject((p) => { p.settings.showArrows = arrows.checked; }));

  document.querySelectorAll('.tab').forEach((tab) => {
    tab.addEventListener('click', () => selectTab(tab.dataset.tab));
  });

  store.subscribe((reason) => {
    if (reason === 'selection' && (store.selection.nodeIds.length || store.selection.edgeId) && store.mode === 'edit') {
      selectTab('element');
    }
    if (reason === 'replace' || reason === 'history') arrows.checked = store.settings.showArrows;
    renderIssuesSummary(store);
  });
  renderIssuesSummary(store);

  return { store, canvas, runner, template: PAGE_TEMPLATE };
}

main();
