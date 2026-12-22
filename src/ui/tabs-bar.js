import { addTab, renameTab, duplicateTab, removeTab } from '../model/project.js';

// Barra de abas embaixo do quadro: trocar, criar, renomear, duplicar e excluir abas.
export function createTabsBar(el, store) {
  let renaming = null; // id da aba sendo renomeada
  let menuOpen = false;
  let confirmDelete = false;
  let confirmTimer = null;

  function closeMenu() {
    menuOpen = false;
    confirmDelete = false;
    clearTimeout(confirmTimer);
  }

  function startRename(id) {
    if (store.mode !== 'edit') return;
    closeMenu();
    renaming = id;
    render();
  }

  function finishRename(id, value, save) {
    if (renaming !== id) return;
    renaming = null;
    if (save) store.updateProject((p) => renameTab(p, id, value));
    else render();
  }

  function render() {
    const p = store.project;
    const running = store.mode !== 'edit';
    const locked = store.settings.studentMode; // modo aluno: abas não mudam (regra e cenários vão junto)
    el.replaceChildren();

    for (const tab of p.tabs) {
      const active = tab.id === p.activeTabId;
      if (renaming === tab.id) {
        const input = document.createElement('input');
        input.className = 'sheet-tab-input';
        input.value = tab.name;
        input.setAttribute('aria-label', 'Nome da aba');
        input.addEventListener('keydown', (ev) => {
          if (ev.key === 'Enter') finishRename(tab.id, input.value, true);
          if (ev.key === 'Escape') finishRename(tab.id, input.value, false);
        });
        input.addEventListener('blur', () => finishRename(tab.id, input.value, true));
        el.append(input);
        input.focus();
        input.select();
        continue;
      }

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `sheet-tab${active ? ' active' : ''}`;
      btn.setAttribute('role', 'tab');
      btn.setAttribute('aria-selected', String(active));
      btn.textContent = tab.name;
      btn.title = locked ? 'Clique para abrir' : 'Clique para abrir; duplo clique para renomear';
      btn.disabled = running && !active;
      btn.addEventListener('click', () => { closeMenu(); store.setActiveTab(tab.id); });
      if (!locked) btn.addEventListener('dblclick', () => startRename(tab.id));
      el.append(btn);

      if (active && !locked) {
        const more = document.createElement('button');
        more.type = 'button';
        more.className = 'sheet-tab-more';
        more.textContent = '⋯';
        more.title = 'Mais ações desta aba';
        more.setAttribute('aria-haspopup', 'true');
        more.setAttribute('aria-expanded', String(menuOpen));
        more.disabled = running;
        more.addEventListener('click', () => {
          if (menuOpen) closeMenu(); else menuOpen = true;
          render();
        });
        el.append(more);
        if (menuOpen) el.append(buildMenu(tab, more));
      }
    }

    if (locked) return;
    const add = document.createElement('button');
    add.type = 'button';
    add.className = 'sheet-tab-add';
    add.textContent = '+';
    add.title = 'Nova aba';
    add.setAttribute('aria-label', 'Nova aba');
    add.disabled = running;
    add.addEventListener('click', () => { closeMenu(); store.updateProject((pp) => addTab(pp)); });
    el.append(add);
  }

  function buildMenu(tab, anchor) {
    const menu = document.createElement('div');
    menu.className = 'sheet-tab-menu';
    menu.setAttribute('role', 'menu');
    // Fixo na tela (a barra rola na horizontal e cortaria um menu absoluto), acima do botão.
    const rect = anchor.getBoundingClientRect();
    menu.style.left = `${rect.left}px`;
    menu.style.bottom = `${window.innerHeight - rect.top + 4}px`;
    const item = (label, onClick, disabled = false) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.setAttribute('role', 'menuitem');
      b.textContent = label;
      b.disabled = disabled;
      b.addEventListener('click', onClick);
      menu.append(b);
      return b;
    };
    item('Renomear', () => startRename(tab.id));
    item('Duplicar', () => { closeMenu(); store.updateProject((p) => duplicateTab(p, tab.id)); });
    const only = store.project.tabs.length === 1;
    const del = item(confirmDelete ? 'Clique de novo para excluir' : 'Excluir', () => {
      if (!confirmDelete) {
        confirmDelete = true;
        confirmTimer = setTimeout(() => { confirmDelete = false; render(); }, 3000);
        render();
        return;
      }
      closeMenu();
      store.updateProject((p) => removeTab(p, tab.id));
    }, only);
    del.classList.add('danger');
    if (only) del.title = 'O projeto precisa ter pelo menos uma aba';
    return menu;
  }

  document.addEventListener('pointerdown', (ev) => {
    if (menuOpen && !el.contains(ev.target)) { closeMenu(); render(); }
  });

  store.subscribe((reason) => {
    if (['tab', 'project', 'replace', 'mode', 'history'].includes(reason)) {
      if (reason !== 'project') closeMenu();
      render();
    }
  });
  render();
}
