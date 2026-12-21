import { getNode, updateNode, removeNode, removeEdge } from '../model/diagram.js';

const VERB_HELP = {
  receber: { placeholder: 'idade', hint: 'Nome da variável que vai guardar o valor digitado. Sem acento e sem começar com número.' },
  calcular: { placeholder: 'media = (nota1 + nota2) / 2', hint: 'NOME = conta. Operadores: + - * / % e parênteses. Decimais com ponto: 0.5' },
  exibir: { placeholder: '"Olá, " + nome', hint: 'Texto entre aspas, variável ou conta. Use + para juntar textos.' },
};

function html(strings, ...values) {
  const escape = (v) => String(v ?? '')
    .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
  return strings.reduce((out, s, i) => out + s + (i < values.length ? escape(values[i]) : ''), '');
}

const LANGUAGE_GUIDE = `
  <h2>Nenhum elemento selecionado</h2>
  <p class="hint">Use a barra de cima para adicionar elementos e clique em um deles para editar.</p>
  <h3>Ações (retângulo)</h3>
  <p><code>receber idade</code> guarda o valor digitado.<br>
  <code>calcular media = (n1 + n2) / 2</code> faz uma conta.<br>
  <code>exibir "Olá " + nome</code> mostra um resultado.</p>
  <h3>Condições (losango)</h3>
  <p><code>=</code> <code>!=</code> <code>&lt;</code> <code>&gt;</code> <code>&lt;=</code> <code>&gt;=</code>
  e para juntar: <code>idade &lt; 18 e responsavel &gt;= 1</code>, <code>a &gt; 1 ou b &gt; 1</code>.</p>
  <h3>Lembretes</h3>
  <p class="hint">Variáveis sem acento e sem começar com número. Decimais com ponto (3.5).
  A conta segue a ordem da matemática: <code>n1 + n2 / 2</code> divide só o n2.</p>
`;

export function createInspector(el, store) {
  let currentKey = null;

  function selectionKey() {
    const { nodeId, edgeId } = store.selection;
    if (nodeId) {
      const node = getNode(store.get(), nodeId);
      return node ? `n:${node.id}:${node.type}:${node.verb ?? ''}:${store.mode}` : 'none';
    }
    if (edgeId) {
      const e = store.get().edges.find((x) => x.id === edgeId);
      const manual = e && (e.fromSide || e.toSide || Number.isFinite(e.mid)) ? 'm' : 'a';
      return `e:${edgeId}:${manual}:${store.mode}`;
    }
    return `none:${store.mode}`;
  }

  function renderForm() {
    const d = store.get();
    const { nodeId, edgeId } = store.selection;
    const node = nodeId ? getNode(d, nodeId) : null;
    const edge = edgeId ? d.edges.find((e) => e.id === edgeId) : null;
    const disabled = store.mode !== 'edit' ? 'disabled' : '';

    if (node?.type === 'action') {
      const help = VERB_HELP[node.verb];
      el.innerHTML = html`
        <h2>Ação</h2>
        <div class="field">
          <label for="insp-verb">O que este passo faz</label>
          <select id="insp-verb" ${disabled}>
            <option value="">Escolha…</option>
            <option value="receber">receber (pede um valor)</option>
            <option value="calcular">calcular (faz uma conta)</option>
            <option value="exibir">exibir (mostra um resultado)</option>
          </select>
        </div>
        <div class="field">
          <label for="insp-text">${node.verb || 'Texto'}</label>
          <input type="text" id="insp-text" class="code-input" autocomplete="off" spellcheck="false"
            placeholder="${help?.placeholder ?? ''}" value="${node.text ?? ''}" ${disabled}>
          <span class="hint">${help?.hint ?? 'Escolha primeiro o que este passo faz.'}</span>
        </div>`;
      el.querySelector('#insp-verb').value = node.verb ?? '';
    } else if (node?.type === 'decision') {
      el.innerHTML = html`
        <h2>Condição</h2>
        <div class="field">
          <label for="insp-cond">Condição</label>
          <input type="text" id="insp-cond" class="code-input" autocomplete="off" spellcheck="false"
            placeholder="idade < 18" value="${node.condition ?? ''}" ${disabled}>
          <span class="hint">Compare com = != &lt; &gt; &lt;= &gt;= e junte comparações com "e" ou "ou".
          Ligue uma saída true e uma false.</span>
        </div>`;
    } else if (node?.type === 'end') {
      el.innerHTML = '<h2>Saída</h2><p class="hint">Fim do fluxo: todos os caminhos terminam aqui. Só existe um círculo de saída por diagrama.</p>';
    } else if (node?.type === 'start') {
      el.innerHTML = '<h2>Entrada</h2><p class="hint">Início do fluxo: a bolinha nasce aqui. Ligue a entrada ao primeiro passo.</p>';
    } else if (edge) {
      el.innerHTML = html`
        <h2>Linha${edge.label ? ` ${edge.label}` : ''}</h2>
        <p class="hint">Arraste as bolinhas das pontas para trocar o lado por onde a linha sai ou chega,
        e o quadradinho do meio para mover o trecho do meio.</p>
        <div class="row">
          <button type="button" class="btn" id="insp-auto" ${disabled}
            ${edge.fromSide || edge.toSide || Number.isFinite(edge.mid) ? '' : 'disabled'}>Voltar ao automático</button>
        </div>`;
    } else {
      el.innerHTML = LANGUAGE_GUIDE;
    }

    if (node || edge) {
      const actions = document.createElement('div');
      actions.className = 'row';
      actions.innerHTML = `<button type="button" class="btn btn-danger" id="insp-delete" ${disabled}>Excluir ${node ? 'elemento' : 'linha'}</button>`;
      el.append(actions);
    }
    const issuesBox = document.createElement('div');
    issuesBox.id = 'insp-issues';
    el.append(issuesBox);

    const bind = (selector, prop) => {
      el.querySelector(selector)?.addEventListener('input', (ev) => {
        store.update((dd) => updateNode(dd, node.id, { [prop]: ev.target.value }));
      });
    };
    bind('#insp-text', 'text');
    bind('#insp-cond', 'condition');
    el.querySelector('#insp-verb')?.addEventListener('change', (ev) => {
      store.update((dd) => updateNode(dd, node.id, { verb: ev.target.value }));
    });
    el.querySelector('#insp-auto')?.addEventListener('click', () => {
      store.update((dd) => {
        const e = dd.edges.find((x) => x.id === edge.id);
        if (e) { delete e.fromSide; delete e.toSide; delete e.mid; }
      });
    });
    el.querySelector('#insp-delete')?.addEventListener('click', () => {
      store.update((dd) => (node ? removeNode(dd, node.id) : removeEdge(dd, edge.id)));
      store.setSelection({});
    });
  }

  function renderIssues() {
    const box = el.querySelector('#insp-issues');
    if (!box) return;
    const { nodeId } = store.selection;
    const issues = nodeId && store.mode === 'edit' ? store.issues.filter((i) => i.nodeId === nodeId) : [];
    box.innerHTML = issues.length
      ? `<h3>Problemas</h3><ul class="issue-list">${issues.map((i) => html`<li class="${i.severity}">${i.message}</li>`).join('')}</ul>`
      : '';
  }

  function refresh() {
    const key = selectionKey();
    if (key !== currentKey) {
      currentKey = key;
      renderForm();
    }
    renderIssues();
  }

  store.subscribe(refresh);
  refresh();
}
