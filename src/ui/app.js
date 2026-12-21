import { createDiagram, addNode } from '../model/diagram.js';
import { createStore } from './store.js';
import { showToast } from './toast.js';
import { createCanvas } from './canvas.js';
import { createInspector } from './inspector.js';
import { installConnect } from './connect.js';
import { createRunner } from './runner.js';
import { createScenariosPanel } from './scenarios-panel.js';
import { loadInitialDiagram, installAutosave, installFileActions } from './export.js';

// Cópia da página antes de qualquer mudança no DOM: base da exportação em HTML.
const PAGE_TEMPLATE = `<!DOCTYPE html>\n${document.documentElement.outerHTML}`;

export function newDefaultDiagram() {
  const d = createDiagram();
  addNode(d, 'start', { x: 360, y: 96 });
  addNode(d, 'end', { x: 360, y: 456 });
  return d;
}

export function selectTab(name) {
  document.querySelectorAll('.tab').forEach((tab) => {
    tab.setAttribute('aria-selected', String(tab.dataset.tab === name));
  });
  document.querySelectorAll('.panel').forEach((panel) => {
    panel.hidden = panel.dataset.panel !== name;
  });
}

function renderIssuesSummary(store) {
  const box = document.getElementById('issues-summary');
  if (store.mode !== 'edit') { box.replaceChildren(); return; }
  const errors = store.issues.filter((i) => i.severity === 'error');
  const warnings = store.issues.filter((i) => i.severity === 'warning');
  const chips = [];
  for (const issue of store.issues.filter((i) => !i.nodeId)) {
    chips.push({ cls: issue.severity, text: issue.message });
  }
  const parts = [];
  if (errors.length) parts.push(`${errors.length} ${errors.length === 1 ? 'erro' : 'erros'}`);
  if (warnings.length) parts.push(`${warnings.length} ${warnings.length === 1 ? 'aviso' : 'avisos'}`);
  if (parts.length) {
    chips.push({
      cls: errors.length ? 'error' : 'warning',
      text: `${parts.join(' e ')} no diagrama. Clique nos elementos marcados para ver o que corrigir.`,
    });
  } else if (store.get().nodes.length > 2) {
    chips.push({ cls: 'ok', text: 'Diagrama sem problemas. Já dá para executar.' });
  }
  box.replaceChildren(...chips.map(({ cls, text }) => {
    const div = document.createElement('div');
    div.className = `issue-chip ${cls}`;
    div.textContent = text;
    return div;
  }));
}

function main() {
  const initial = loadInitialDiagram(newDefaultDiagram);
  const store = createStore(initial.diagram);
  installAutosave(store, initial.base);
  const canvas = createCanvas(document.getElementById('board'), store);
  installConnect(canvas, store);
  createInspector(document.getElementById('panel-element'), store);
  const runner = createRunner(document.getElementById('panel-run'), canvas, store, { selectTab });
  createScenariosPanel(document.getElementById('panel-scenarios'), store, runner, { selectTab });
  installFileActions(document.getElementById('file-actions'), {
    store, canvas, template: PAGE_TEMPLATE, newDiagram: newDefaultDiagram,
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
  arrows.checked = store.get().settings.showArrows;
  arrows.addEventListener('change', () => store.update((d) => { d.settings.showArrows = arrows.checked; }));

  document.querySelectorAll('.tab').forEach((tab) => {
    tab.addEventListener('click', () => selectTab(tab.dataset.tab));
  });

  store.subscribe((reason) => {
    if (reason === 'selection' && (store.selection.nodeId || store.selection.edgeId) && store.mode === 'edit') {
      selectTab('element');
    }
    if (reason === 'replace') arrows.checked = store.get().settings.showArrows;
    renderIssuesSummary(store);
  });
  renderIssuesSummary(store);

  return { store, canvas, runner, template: PAGE_TEMPLATE };
}

main();
