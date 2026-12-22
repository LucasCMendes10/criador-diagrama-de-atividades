import { getNode, updateNode, removeNode } from '../model/diagram.js';
import { confirmingButton } from './toast.js';

const VERB_HELP = {
  receber: { placeholder: 'Nome da Variável', hint: 'Nome da variável que vai guardar o valor digitado. Sem acento e sem começar com número.' },
  calcular: { placeholder: 'media = (nota1 + nota2) / 2', hint: 'NOME = conta. Operadores: + - * / % e parênteses. Decimais com ponto: 0.5' },
  exibir: { placeholder: '"Olá, " + nome', hint: 'Texto entre aspas, variável ou conta. Use + para juntar textos.' },
};

function html(strings, ...values) {
  const escape = (v) => String(v ?? '')
    .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
  return strings.reduce((out, s, i) => out + s + (i < values.length ? escape(values[i]) : ''), '');
}

// Janela no centro da tela para editar um elemento (abre ao clicar nele sem arrastar).
export function createElementDialog(store) {
  const dialog = document.createElement('dialog');
  dialog.className = 'ask-dialog element-dialog';
  dialog.setAttribute('aria-labelledby', 'elem-title');
  document.body.append(dialog);
  let nodeId = null;
  let formKey = null;

  const close = () => {
    if (dialog.open) dialog.close();
    nodeId = null;
    formKey = null;
  };

  function renderForm(node) {
    let body;
    if (node.type === 'action') {
      const help = VERB_HELP[node.verb];
      body = html`
        <h2 id="elem-title">Ação</h2>
        <div class="field">
          <label for="elem-verb">O que este passo faz</label>
          <select id="elem-verb">
            <option value="">Escolha…</option>
            <option value="receber">receber (pede um valor)</option>
            <option value="calcular">calcular (faz uma conta)</option>
            <option value="exibir">exibir (mostra um resultado)</option>
          </select>
        </div>
        <div class="field">
          <label for="elem-text">${node.verb || 'Texto'}</label>
          <input type="text" id="elem-text" class="code-input" autocomplete="off" spellcheck="false"
            placeholder="${help?.placeholder ?? ''}" value="${node.text ?? ''}">
          <span class="hint">${help?.hint ?? 'Escolha primeiro o que este passo faz.'}</span>
        </div>`;
    } else if (node.type === 'decision') {
      body = html`
        <h2 id="elem-title">Condição</h2>
        <div class="field">
          <label for="elem-cond">Condição</label>
          <input type="text" id="elem-cond" class="code-input" autocomplete="off" spellcheck="false"
            placeholder="Condição" value="${node.condition ?? ''}">
          <span class="hint">Compare com = != &lt; &gt; &lt;= &gt;= e junte comparações com "e" ou "ou".
          Ligue uma saída true e uma false.</span>
        </div>`;
    } else if (node.type === 'end') {
      body = '<h2 id="elem-title">Saída</h2><p class="hint">Fim do fluxo: todos os caminhos terminam aqui. Só existe um círculo de saída por diagrama.</p>';
    } else {
      body = '<h2 id="elem-title">Entrada</h2><p class="hint">Início do fluxo: a bolinha nasce aqui. Ligue a entrada ao primeiro passo.</p>';
    }
    dialog.innerHTML = `${body}
      <div id="elem-issues"></div>
      <div class="row dialog-actions">
        <button type="button" class="btn btn-danger" id="elem-delete">Excluir elemento</button>
        <button type="button" class="btn btn-primary" id="elem-close">Fechar</button>
      </div>`;
    const verb = dialog.querySelector('#elem-verb');
    if (verb) {
      verb.value = node.verb ?? '';
      verb.addEventListener('change', () => store.update((d) => updateNode(d, node.id, { verb: verb.value })));
    }
    const bind = (selector, prop) => {
      dialog.querySelector(selector)?.addEventListener('input', (ev) => {
        store.update((d) => updateNode(d, node.id, { [prop]: ev.target.value }), { group: `campo:${node.id}:${prop}` });
      });
    };
    bind('#elem-text', 'text');
    bind('#elem-cond', 'condition');
    dialog.querySelector('#elem-close').addEventListener('click', close);
    confirmingButton(dialog.querySelector('#elem-delete'), 'Excluir elemento', 'Clique de novo para excluir', () => {
      const id = node.id;
      close();
      store.update((d) => removeNode(d, id));
      store.setSelection({});
    });
  }

  function renderIssues() {
    const box = dialog.querySelector('#elem-issues');
    if (!box) return;
    const issues = store.issues.filter((i) => i.nodeId === nodeId);
    box.innerHTML = issues.length
      ? `<h3>Problemas</h3><ul class="issue-list">${issues.map((i) => html`<li class="${i.severity}">${i.message}</li>`).join('')}</ul>`
      : '';
  }

  function refresh() {
    const node = nodeId && getNode(store.get(), nodeId);
    if (!node) { close(); return; }
    const key = `${node.id}:${node.type}:${node.verb ?? ''}`;
    if (key !== formKey) {
      const focusedId = document.activeElement?.id;
      formKey = key;
      renderForm(node);
      if (focusedId) dialog.querySelector(`#${focusedId}`)?.focus();
    }
    renderIssues();
  }

  function open(id) {
    if (store.mode !== 'edit' || !getNode(store.get(), id)) return;
    nodeId = id;
    formKey = null;
    refresh();
    if (!dialog.open) dialog.showModal();
    dialog.querySelector('input, select, #elem-close')?.focus();
  }

  dialog.addEventListener('close', () => { nodeId = null; formKey = null; });
  // Clique fora da caixa (no fundo escurecido) fecha.
  dialog.addEventListener('click', (ev) => { if (ev.target === dialog) close(); });

  store.subscribe((reason) => {
    if (!dialog.open) return;
    if (reason === 'tab' || reason === 'replace' || (reason === 'mode' && store.mode !== 'edit')) { close(); return; }
    refresh();
  });

  return { open, close };
}
