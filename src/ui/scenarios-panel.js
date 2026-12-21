import { runScenario } from '../engine/scenarios.js';
import { receberVariables } from '../engine/analysis.js';
import { validate, hasErrors } from '../engine/validator.js';
import { addScenario, updateScenario, removeScenario } from '../model/diagram.js';
import { inputProblem } from '../lang/values.js';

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
  return JSON.stringify([d.nodes.map(({ x, y, ...rest }) => rest), d.edges, d.settings.stepLimit]);
}

export function createScenariosPanel(el, store, runner, { selectTab } = {}) {
  const results = new Map();
  const revealed = new Set();
  let editing = null; // null | 'new' | id do cenário
  let signature = flowSignature(store.get());

  function endNames() {
    return [...new Set(store.get().nodes.filter((n) => n.type === 'end' && n.name?.trim()).map((n) => n.name.trim()))];
  }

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
    const items = d.scenarios.map((s) => {
      const result = results.get(s.id);
      const badge = result ? BADGES[result.status] : null;
      const inputs = Object.entries(s.inputs ?? {}).filter(([, v]) => v !== '');
      const hidden = s.hideExpected && !revealed.has(s.id);
      const expected = hidden
        ? '<span class="hint">Saída esperada escondida até executar</span>'
        : `Esperado: ${s.expectedOutputs.map((o) => `'${esc(o)}'`).join(', ')}${s.expectedEnd ? ` · termina em ${esc(s.expectedEnd)}` : ''}`;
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
            <button type="button" class="btn" data-act="edit">Editar</button>
            <button type="button" class="btn btn-danger" data-act="delete">Excluir</button>
          </div>
        </li>`;
    });
    el.innerHTML = `
      <h2>Cenários de teste</h2>
      <p class="hint">Um cenário guarda valores de entrada e a saída esperada, para conferir se o fluxo segue a regra.</p>
      ${items.length ? `<ul class="scenario-list">${items.join('')}</ul>` : '<p class="empty-state">Nenhum cenário ainda.</p>'}
      <div class="row">
        <button type="button" class="btn btn-primary" id="sc-new">Novo cenário</button>
        <button type="button" class="btn" id="sc-run-all" ${items.length ? '' : 'disabled'}>Executar todos</button>
      </div>
      <p class="hint" id="sc-message"></p>`;

    el.querySelector('#sc-new').addEventListener('click', () => { editing = 'new'; render(); });
    el.querySelector('#sc-run-all').addEventListener('click', runAll);
    el.querySelectorAll('.scenario').forEach((li) => {
      const id = li.dataset.id;
      li.querySelector('[data-act="run"]').addEventListener('click', () => runOne(id));
      li.querySelector('[data-act="edit"]').addEventListener('click', () => { editing = id; render(); });
      li.querySelector('[data-act="delete"]').addEventListener('click', () => {
        results.delete(id);
        store.update((dd) => removeScenario(dd, id));
      });
    });
  }

  function renderForm() {
    const d = store.get();
    const existing = editing === 'new' ? null : d.scenarios.find((s) => s.id === editing);
    const s = existing ?? { name: '', inputs: {}, expectedOutputs: [], expectedEnd: '', hideExpected: false };
    const vars = receberVariables(d);
    const ends = endNames();
    el.innerHTML = `
      <h2>${existing ? 'Editar cenário' : 'Novo cenário'}</h2>
      <form id="sc-form">
        <div class="field">
          <label for="sc-name">Nome</label>
          <input type="text" id="sc-name" value="${esc(s.name)}" placeholder="Menor de idade" autocomplete="off">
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
        <div class="field">
          <label for="sc-end">Deve terminar em</label>
          <select id="sc-end">
            <option value="">Não conferir</option>
            ${ends.map((n) => `<option value="${esc(n)}">${esc(n)}</option>`).join('')}
          </select>
          ${ends.length ? '' : '<span class="hint">Dê nome aos círculos de saída para poder conferir onde o fluxo termina.</span>'}
        </div>
        <label class="check"><input type="checkbox" id="sc-hide" ${s.hideExpected ? 'checked' : ''}> Esconder a saída esperada até executar</label>
        <p class="hint" id="sc-form-error" role="alert"></p>
        <div class="row">
          <button type="submit" class="btn btn-primary">Salvar cenário</button>
          <button type="button" class="btn" id="sc-cancel">Cancelar</button>
        </div>
      </form>`;
    el.querySelector('#sc-end').value = s.expectedEnd ?? '';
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
        expectedEnd: el.querySelector('#sc-end').value,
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

  function blockedMessage() {
    if (!hasErrors(validate(store.get()))) return null;
    return 'Corrija os erros marcados no diagrama antes de executar os cenários.';
  }

  function setMessage(text) {
    const box = el.querySelector('#sc-message');
    if (box) box.textContent = text ?? '';
  }

  async function runOne(id) {
    const d = store.get();
    const scenario = d.scenarios.find((s) => s.id === id);
    if (!scenario || store.mode !== 'edit') return;
    const blocked = blockedMessage();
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
    const blocked = blockedMessage();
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
    if (reason === 'replace') { results.clear(); revealed.clear(); editing = null; }
    const next = flowSignature(store.get());
    if (next !== signature) { results.clear(); signature = next; }
    if (reason === 'diagram' || reason === 'replace') {
      if (!editing) render();
    }
  });
  render();
}
