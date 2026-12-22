import { runScenario } from '../engine/scenarios.js';
import { receberVariables } from '../engine/analysis.js';
import { addScenario, updateScenario, removeScenario } from '../model/diagram.js';
import { inputProblem } from '../lang/values.js';
import { blockedMessage } from './runner.js';
import { confirmingButton } from './toast.js';

const BADGES = {
  pass: { cls: 'pass', text: '✓ Passou' },
  fail: { cls: 'fail', text: '✗ Falhou' },
  loop: { cls: 'loop', text: '∞ Loop infinito' },
  error: { cls: 'error', text: '⚠ Erro' },
};

function esc(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
}

// Assinatura da parte do diagrama que muda o resultado dos cenários.
function flowSignature(d) {
  return JSON.stringify([d.nodes.map(({ x, y, ...rest }) => rest), d.edges]);
}

export function createScenariosPanel(el, store, runner, { selectTab } = {}) {
  // Resultados, cenários revelados e assinatura do fluxo guardados por aba.
  const perTab = new Map();
  const stateFor = (tabId) => {
    if (!perTab.has(tabId)) perTab.set(tabId, { results: new Map(), revealed: new Set(), signature: flowSignature(store.get()) });
    return perTab.get(tabId);
  };
  let state = stateFor(store.project.activeTabId);
  let { results, revealed } = state;
  let editing = null; // null | 'new' | id do cenário



  function resultDetail(result) {
    if (!result) return '';
    const lines = [];
    if (result.error) lines.push(result.error.message);
    lines.push(...result.mismatches);
    if (result.status !== 'error' && result.outputs.length) lines.push(`Saiu: ${result.outputs.map((o) => `'${o}'`).join(', ')}`);
    return lines.length ? `<ul class="scenario-detail">${lines.map((l) => `<li>${esc(l)}</li>`).join('')}</ul>` : '';
  }

  function renderList() {
    const d = store.get();
    const locked = store.settings.studentMode; // modo aluno: só executar
    const items = d.scenarios.map((s) => {
      const result = results.get(s.id);
      const badge = result ? BADGES[result.status] : null;
      const inputs = Object.entries(s.inputs ?? {}).filter(([, v]) => v !== '');
      const hidden = s.hideExpected && !revealed.has(s.id);
      const expected = hidden
        ? '<span class="hint">Saída esperada escondida até executar</span>'
        : `Esperado: ${s.expectedOutputs.map((o) => `'${esc(o)}'`).join(', ')}`;
      return `
        <li class="scenario" data-id="${esc(s.id)}">
          <div class="scenario-head">
            <span class="scenario-name">${esc(s.name)}</span>
            <span class="badge ${badge?.cls ?? ''}">${badge?.text ?? 'Não executado'}</span>
          </div>
          <div class="hint">${inputs.length ? inputs.map(([k, v]) => `${esc(k)} = ${esc(v)}`).join(', ') : 'Sem valores de entrada'}</div>
          <div class="hint">${expected}</div>
          ${resultDetail(result)}
          <div class="row">
            <button type="button" class="btn btn-primary" data-act="run">Executar</button>
            ${locked ? '' : `<button type="button" class="btn" data-act="edit">Editar</button>
            <button type="button" class="btn btn-danger" data-act="delete">Excluir</button>`}
          </div>
        </li>`;
    });
    el.innerHTML = `
      <h2>Cenários de teste</h2>
      ${locked ? '<p class="rule-note">Cenários definidos pelo professor</p>' : ''}
      <p class="hint">Um cenário guarda valores de entrada e a saída esperada, para conferir se o fluxo segue a regra.</p>
      ${items.length ? `<ul class="scenario-list">${items.join('')}</ul>` : '<p class="empty-state">Nenhum cenário ainda.</p>'}
      <div class="row">
        ${locked ? '' : '<button type="button" class="btn btn-primary" id="sc-new">Novo cenário</button>'}
        <button type="button" class="btn" id="sc-run-all" ${items.length ? '' : 'disabled'}>Executar todos</button>
      </div>
      <p class="hint" id="sc-message"></p>`;

    el.querySelector('#sc-new')?.addEventListener('click', () => { editing = 'new'; render(); });
    el.querySelector('#sc-run-all').addEventListener('click', runAll);
    el.querySelectorAll('.scenario').forEach((li) => {
      const id = li.dataset.id;
      li.querySelector('[data-act="run"]').addEventListener('click', () => runOne(id));
      if (locked) return;
      li.querySelector('[data-act="edit"]').addEventListener('click', () => { editing = id; render(); });
      confirmingButton(li.querySelector('[data-act="delete"]'), 'Excluir', 'Clique de novo para excluir', () => {
        results.delete(id);
        store.update((dd) => removeScenario(dd, id));
      });
    });
  }

  function renderForm() {
    const d = store.get();
    const existing = editing === 'new' ? null : d.scenarios.find((s) => s.id === editing);
    const s = existing ?? { name: '', inputs: {}, expectedOutputs: [], hideExpected: false };
    const vars = receberVariables(d);
    el.innerHTML = `
      <h2>${existing ? 'Editar cenário' : 'Novo cenário'}</h2>
      <form id="sc-form">
        <div class="field">
          <label for="sc-name">Nome</label>
          <input type="text" id="sc-name" value="${esc(s.name)}" placeholder="Nome do Cenário" autocomplete="off">
        </div>
        <h3>Valores de entrada</h3>
        ${vars.length ? vars.map((v) => `
          <div class="field">
            <label for="sc-in-${esc(v)}">${esc(v)}</label>
            <input type="text" class="code-input" id="sc-in-${esc(v)}" data-var="${esc(v)}" value="${esc(s.inputs?.[v] ?? '')}" autocomplete="off" spellcheck="false">
          </div>`).join('') : '<p class="hint">O diagrama não tem nenhum receber.</p>'}
        <div class="field">
          <label for="sc-expected">Saída esperada (uma por linha, na ordem)</label>
          <textarea id="sc-expected" class="code-input" spellcheck="false">${esc(s.expectedOutputs.join('\n'))}</textarea>
          <span class="hint">O que cada exibir deve mostrar. Obrigatório.</span>
        </div>
        <label class="check"><input type="checkbox" id="sc-hide" ${s.hideExpected ? 'checked' : ''}> Esconder a saída esperada até executar</label>
        <p class="hint" id="sc-form-error" role="alert"></p>
        <div class="row">
          <button type="submit" class="btn btn-primary">Salvar cenário</button>
          <button type="button" class="btn" id="sc-cancel">Cancelar</button>
        </div>
      </form>`;
    el.querySelector('#sc-cancel').addEventListener('click', () => { editing = null; render(); });
    el.querySelector('#sc-form').addEventListener('submit', (ev) => {
      ev.preventDefault();
      const expectedOutputs = el.querySelector('#sc-expected').value.split('\n').map((l) => l.trim()).filter((l) => l !== '');
      if (expectedOutputs.length === 0) {
        el.querySelector('#sc-form-error').textContent = 'Escreva pelo menos uma saída esperada.';
        el.querySelector('#sc-expected').focus();
        return;
      }
      const inputs = {};
      el.querySelectorAll('[data-var]').forEach((input) => { inputs[input.dataset.var] = input.value; });
      const bad = Object.entries(inputs).find(([, v]) => inputProblem(v));
      if (bad) {
        el.querySelector('#sc-form-error').textContent = `Valor de ${bad[0]}: ${inputProblem(bad[1])}`;
        el.querySelector(`[data-var="${CSS.escape(bad[0])}"]`).focus();
        return;
      }
      const data = {
        name: el.querySelector('#sc-name').value.trim() || `Cenário ${d.scenarios.length + (existing ? 0 : 1)}`,
        inputs,
        expectedOutputs,
        hideExpected: el.querySelector('#sc-hide').checked,
      };
      const id = editing;
      editing = null;
      if (existing) {
        results.delete(id);
        store.update((dd) => updateScenario(dd, id, data));
      } else {
        store.update((dd) => addScenario(dd, data));
      }
    });
  }

  function render() {
    if (editing) renderForm(); else renderList();
  }

  function scenarioBlock() {
    return blockedMessage(store.get());
  }

  function setMessage(text) {
    const box = el.querySelector('#sc-message');
    if (box) box.textContent = text ?? '';
  }

  async function runOne(id) {
    const d = store.get();
    const scenario = d.scenarios.find((s) => s.id === id);
    if (!scenario || store.mode !== 'edit') return;
    const blocked = scenarioBlock();
    if (blocked) { setMessage(blocked); return; }
    const result = runScenario(d, scenario);
    // Com entrada faltando não anima: a bolinha pararia pedindo o valor.
    if (result.error?.code !== 'MISSING_INPUT') {
      const inputs = Object.fromEntries(Object.entries(scenario.inputs ?? {}).filter(([, v]) => String(v).trim() !== ''));
      await runner.start(inputs);
    }
    results.set(id, result);
    revealed.add(id);
    selectTab?.('scenarios');
    render();
  }

  function runAll() {
    const blocked = scenarioBlock();
    if (blocked) { setMessage(blocked); return; }
    const d = store.get();
    for (const s of d.scenarios) {
      results.set(s.id, runScenario(d, s));
      revealed.add(s.id);
    }
    render();
    const passed = d.scenarios.filter((s) => results.get(s.id).status === 'pass').length;
    setMessage(`${passed} de ${d.scenarios.length} cenários passaram.`);
  }

  store.subscribe((reason) => {
    if (reason === 'replace') perTab.clear();
    if (reason === 'project' || reason === 'tab' || reason === 'history') {
      // Aba excluída: esquece os resultados (o id pode ser reaproveitado por uma aba nova).
      for (const id of perTab.keys()) if (!store.project.tabs.some((t) => t.id === id)) perTab.delete(id);
    }
    if (reason === 'replace' || reason === 'tab' || reason === 'history') {
      editing = null;
      state = stateFor(store.project.activeTabId);
      ({ results, revealed } = state);
    }
    const next = flowSignature(store.get());
    if (next !== state.signature) { results.clear(); state.signature = next; }
    if (['diagram', 'project', 'tab', 'replace', 'history'].includes(reason)) {
      if (!editing) render();
    }
  });
  render();
}
