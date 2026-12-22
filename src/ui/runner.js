import { createRun } from '../engine/interpreter.js';
import { receberVariables } from '../engine/analysis.js';
import { validate, hasErrors, RUN_ONLY_CODES } from '../engine/validator.js';
import { formatValue, inputProblem, askProblem } from '../lang/values.js';
import { getNode } from '../model/diagram.js';
import { svgEl } from './canvas.js';
import { pointAlong, nodeSize } from './geometry.js';

const TYPE_LABEL = { number: 'número', text: 'texto' };

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function escapeHtml(value) {
  return String(value ?? '')
    .replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
}

// Motivo de não poder executar (ou null): primeiro o que falta (entrada/saída), que só é
// avisado aqui; depois os erros marcados no quadro.
export function blockedMessage(d) {
  const issues = validate(d);
  if (!hasErrors(issues)) return null;
  const missing = issues.filter((i) => RUN_ONLY_CODES.includes(i.code)).map((i) => `${i.message}.`);
  if (missing.length) return missing.join(' ');
  return 'Corrija os erros marcados no diagrama antes de executar.';
}

// Painel "Executar" e a animação da bolinha sobre o quadro.
export function createRunner(el, canvas, store, { selectTab } = {}) {
  const formsByTab = new Map(); // valores do formulário de cada aba
  const formValues = () => {
    const id = store.project.activeTabId;
    if (!formsByTab.has(id)) formsByTab.set(id, {});
    return formsByTab.get(id);
  };
  const wrap = canvas.svg.parentElement;
  const reducedMotion = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  let session = null; // { cancelled, askCancel }
  let ball = null;
  let speed = 1100; // meio da barra (200..2000 → duração 2200 - valor)

  el.innerHTML = `
    <h2>Executar o fluxo</h2>
    <details class="run-inputs" open>
      <summary>Valores de entrada</summary>
      <label class="check"><input type="checkbox" id="run-use-form"> Preencher os valores antes de executar</label>
      <p class="hint" id="run-form-hint"></p>
      <div id="run-form"></div>
    </details>
    <div class="row">
      <button type="button" class="btn btn-primary" id="run-start">Executar</button>
      <button type="button" class="btn" id="run-stop" disabled>Parar</button>
    </div>
    <div class="field" style="margin-top:12px">
      <label for="run-speed">Velocidade da bolinha</label>
      <input type="range" id="run-speed" min="200" max="2000" step="100" value="${2200 - speed}">
    </div>
    <section class="output-console" aria-labelledby="run-output-title">
      <h3 id="run-output-title">Saída do programa</h3>
      <ol class="output-log" id="run-output" aria-live="polite"></ol>
      <p class="output-empty">O que o fluxo exibir aparece aqui.</p>
    </section>
    <div id="run-status"></div>
    <h3>Variáveis</h3>
    <table class="var-table"><thead><tr><th>Nome</th><th>Valor</th><th>Tipo</th></tr></thead><tbody id="run-vars"></tbody></table>
    <p class="hint" id="run-vars-empty">Nenhuma variável criada ainda.</p>`;

  const useForm = el.querySelector('#run-use-form');
  const formBox = el.querySelector('#run-form');
  const formHint = el.querySelector('#run-form-hint');
  const startBtn = el.querySelector('#run-start');
  const stopBtn = el.querySelector('#run-stop');
  const statusBox = el.querySelector('#run-status');
  const varsBody = el.querySelector('#run-vars');
  const varsEmpty = el.querySelector('#run-vars-empty');
  const outputLog = el.querySelector('#run-output');
  const speedInput = el.querySelector('#run-speed');

  speedInput.addEventListener('input', () => { speed = 2200 - Number(speedInput.value); });
  useForm.checked = store.settings.useForm;
  useForm.addEventListener('change', () => {
    store.updateProject((p) => { p.settings.useForm = useForm.checked; });
  });

  function renderForm() {
    const names = receberVariables(store.get());
    const show = store.settings.useForm;
    useForm.checked = show;
    formHint.textContent = show
      ? (names.length ? 'Campo vazio: a bolinha pergunta o valor quando chegar no receber.' : 'O diagrama ainda não tem nenhum receber.')
      : 'A bolinha vai parar em cada receber e pedir o valor.';
    if (!show) { formBox.replaceChildren(); return; }
    const focused = document.activeElement?.dataset?.var;
    formBox.innerHTML = names.map((name) => `
      <div class="field">
        <label for="run-in-${escapeHtml(name)}">${escapeHtml(name)}</label>
        <input type="text" class="code-input" id="run-in-${escapeHtml(name)}" data-var="${escapeHtml(name)}"
          autocomplete="off" spellcheck="false" value="${escapeHtml(formValues()[name] ?? '')}">
      </div>`).join('');
    formBox.querySelectorAll('input').forEach((input) => {
      input.addEventListener('input', () => { formValues()[input.dataset.var] = input.value; });
      input.addEventListener('keydown', (ev) => { if (ev.key === 'Enter') start(); });
      if (input.dataset.var === focused) input.focus();
    });
  }

  function setStatus(kind, text) {
    statusBox.innerHTML = text ? `<div class="run-status ${kind}">${escapeHtml(text)}</div>` : '';
  }

  function renderVars(env, changedName) {
    const rows = [...env.entries()].map(([name, value]) => `
      <tr class="${name === changedName ? 'changed' : ''}">
        <td>${escapeHtml(name)}</td>
        <td class="value">${escapeHtml(value.type === 'text' ? `"${value.value}"` : formatValue(value))}</td>
        <td>${TYPE_LABEL[value.type]}</td>
      </tr>`);
    varsBody.innerHTML = rows.join('');
    varsEmpty.hidden = rows.length > 0;
  }

  function clearBoard() {
    canvas.clearHighlights();
    canvas.ballLayer.replaceChildren();
    canvas.overlayLayer.querySelectorAll('.bubble').forEach((b) => b.remove());
    document.querySelectorAll('.ask-dialog:not(.element-dialog)').forEach((b) => b.remove());
    ball = null;
  }

  function placeBall(x, y) {
    if (!ball) {
      ball = svgEl('circle', { class: 'ball', r: 9 });
      canvas.ballLayer.append(ball);
    }
    ball.setAttribute('cx', x);
    ball.setAttribute('cy', y);
  }

  // Leva a bolinha pelo caminho (centro → rota com as dobras → centro).
  function moveAlong(points) {
    const last = points[points.length - 1];
    if (reducedMotion) { placeBall(last.x, last.y); return Promise.resolve(); }
    return new Promise((resolve) => {
      const t0 = performance.now();
      const frame = (now) => {
        if (session?.cancelled) { resolve(); return; }
        const t = Math.min(1, (now - t0) / speed);
        const e = t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2;
        const p = pointAlong(points, e);
        placeBall(p.x, p.y);
        if (t < 1) requestAnimationFrame(frame); else resolve();
      };
      requestAnimationFrame(frame);
    });
  }


  function bubble(node, text, kind = '') {
    const g = svgEl('g', { class: `bubble ${kind}` });
    const label = text.length > 60 ? `${text.slice(0, 59)}…` : text;
    const w = Math.max(44, label.length * (kind === 'error' ? 8.2 : 9.2) + 22);
    const x = node.x + 30;
    const y = node.y - nodeSize(node).h / 2 - 38;
    g.append(svgEl('rect', { x, y, width: w, height: 32, rx: 9 }));
    g.append(svgEl('text', { x: x + 11, y: y + 21 }, label));
    canvas.overlayLayer.append(g);
    return g;
  }

  function askValue(node, variable) {
    return new Promise((resolve) => {
      // Janela no centro da tela; fechar (Esc) interrompe a execução.
      const dialog = document.createElement('dialog');
      dialog.className = 'ask-dialog';
      dialog.innerHTML = `<form>
          <label for="ask-input">Valor de <code>${escapeHtml(variable)}</code></label>
          <input id="ask-input" type="text" autocomplete="off" spellcheck="false">
          <p class="ask-error" role="alert"></p>
          <div class="row">
            <button type="submit" class="btn btn-primary">OK</button>
            <button type="button" class="btn" data-stop>Parar execução</button>
          </div>
        </form>`;
      document.body.append(dialog);
      const input = dialog.querySelector('input');
      let done = false;
      const finish = (value) => {
        if (done) return;
        done = true;
        dialog.close();
        dialog.remove();
        resolve(value);
      };
      dialog.querySelector('form').addEventListener('submit', (ev) => {
        ev.preventDefault();
        const problem = askProblem(input.value);
        if (problem) {
          dialog.querySelector('.ask-error').textContent = problem;
          input.focus();
          return;
        }
        finish(input.value);
      });
      dialog.querySelector('[data-stop]').addEventListener('click', () => finish(null));
      dialog.addEventListener('cancel', (ev) => { ev.preventDefault(); finish(null); });
      dialog.showModal();
      input.focus();
      session.askCancel = () => finish(null);
    });
  }

  function currentInputs() {
    if (!store.settings.useForm) return {};
    return Object.fromEntries(Object.entries(formValues()).filter(([, v]) => v.trim() !== ''));
  }

  async function start(inputsOverride) {
    if (session) return null;
    const d = store.get();
    selectTab?.('run');
    const blocked = blockedMessage(d);
    if (blocked) {
      setStatus('error', blocked);
      return { type: 'blocked' };
    }
    const inputs = inputsOverride ?? currentInputs();
    for (const [name, value] of Object.entries(inputs)) {
      const problem = inputProblem(value);
      if (problem) {
        setStatus('error', `Valor de ${name}: ${problem}`);
        return { type: 'blocked' };
      }
    }

    clearBoard();
    hideOutputCard();
    outputLog.replaceChildren();
    const outputs = [];
    renderVars(new Map());
    setStatus('info', 'Executando…');
    session = { cancelled: false, askCancel: null };
    store.setMode('run');
    startBtn.disabled = true;
    stopBtn.disabled = false;

    const run = createRun(d, { inputs });
    let final = null;
    let previous = null;
    try {
      while (!final) {
        const ev = run.step();
        const node = getNode(d, ev.nodeId);
        if (ev.viaEdgeId && previous) {
          const route = canvas.routeOf(ev.viaEdgeId) ?? [];
          await moveAlong([previous, ...route, node]);
        } else if (node) {
          placeBall(node.x, node.y);
        }
        if (session.cancelled) { final = { type: 'stopped' }; break; }
        if (previous) canvas.highlight(previous.id, null);
        if (node) canvas.highlight(node.id, 'active');
        previous = node;

        if (ev.type === 'visit') {
          if (ev.assigned) renderVars(run.env, ev.assigned.name);
          if (ev.output !== undefined) {
            const li = document.createElement('li');
            li.textContent = ev.output;
            li.className = 'fresh';
            outputLog.append(li);
            outputs.push(ev.output);
            outputLog.scrollTop = outputLog.scrollHeight;
            const b = bubble(node, ev.output);
            setTimeout(() => b.remove(), Math.max(1500, speed * 2));
          }
        } else if (ev.type === 'ask') {
          setStatus('info', `Esperando o valor de ${ev.variable}…`);
          const value = await askValue(node, ev.variable);
          if (value === null || session.cancelled) { final = { type: 'stopped' }; break; }
          run.provideInput(value);
          renderVars(run.env, ev.variable);
          setStatus('info', 'Executando…');
        } else if (ev.type === 'end') {
          final = ev;
          setStatus('end', 'Fim: o fluxo chegou na saída.');
        } else if (ev.type === 'error') {
          final = ev;
          if (ev.nodeId) {
            canvas.highlight(ev.nodeId, 'issue-error');
            const errNode = getNode(d, ev.nodeId);
            if (errNode) bubble(errNode, ev.message, 'error');
          }
          setStatus('error', ev.message);
        }
        if (!final) await wait(reducedMotion ? 0 : speed / 4);
      }
    } finally {
      if (final?.type === 'stopped') setStatus('info', 'Execução interrompida.');
      if (final && final.type !== 'stopped' && outputs.length) showOutputCard(outputs, final.type === 'error');
      session = null;
      startBtn.disabled = false;
      stopBtn.disabled = true;
      store.setMode('edit');
    }
    return final;
  }

  // Cartão sobre o quadro com o que o programa exibiu (aparece ao terminar).
  const outputCard = document.getElementById('output-card');
  function hideOutputCard() {
    if (outputCard) { outputCard.hidden = true; outputCard.replaceChildren(); }
  }
  function showOutputCard(lines, withError) {
    if (!outputCard) return;
    const head = document.createElement('div');
    head.className = 'output-card-head';
    const title = document.createElement('strong');
    title.textContent = withError ? 'Saída do programa (parou com erro)' : 'Saída do programa';
    const close = document.createElement('button');
    close.type = 'button';
    close.className = 'output-card-close';
    close.setAttribute('aria-label', 'Fechar');
    close.textContent = '×';
    close.addEventListener('click', hideOutputCard);
    head.append(title, close);
    const list = document.createElement('ol');
    if (lines.length > 5) {
      const more = document.createElement('li');
      more.className = 'more';
      more.textContent = `… ${lines.length - 5} ${lines.length - 5 === 1 ? 'linha antes' : 'linhas antes'}`;
      list.append(more);
    }
    for (const line of lines.slice(-5)) {
      const li = document.createElement('li');
      li.textContent = line;
      list.append(li);
    }
    outputCard.replaceChildren(head, list);
    outputCard.hidden = false;
  }

  function stop() {
    if (!session) return;
    session.cancelled = true;
    session.askCancel?.();
  }

  startBtn.addEventListener('click', () => start());
  stopBtn.addEventListener('click', stop);

  store.subscribe((reason) => {
    if (reason === 'replace') formsByTab.clear();
    if (reason === 'project' || reason === 'history') {
      for (const id of formsByTab.keys()) if (!store.project.tabs.some((t) => t.id === id)) formsByTab.delete(id);
    }
    if (['diagram', 'tab', 'replace', 'history'].includes(reason) && !session) hideOutputCard();
    if ((reason === 'tab' || reason === 'replace' || reason === 'history') && !session) {
      // O painel mostra só a execução da aba atual.
      setStatus('', '');
      outputLog.replaceChildren();
      renderVars(new Map());
    }
    if (['diagram', 'project', 'tab', 'replace', 'history'].includes(reason)) {
      if (!session) clearBoard();
      renderForm();
    }
  });
  renderForm();
  renderVars(new Map());

  return { start, stop };
}
