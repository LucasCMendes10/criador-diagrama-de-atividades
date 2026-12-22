import { sanitizeHtml, htmlIsPlainish, formatHtmlSource } from '../rule/sanitize.js';
import { markdownToHtml, looksLikeMarkdown } from '../rule/markdown.js';

const RULE_PLACEHOLDER = 'Descreva a regra de negócio que este diagrama representa.';
const RULE_EMPTY_STUDENT = 'O professor não escreveu a regra de negócio deste exercício.';

// Painel da regra de negócio da aba atual: editor sempre formatado, com negrito, itálico,
// Inserir HTML e Markdown colado. Tudo o que entra passa pela limpeza do HTML.
export function createRulePanel(el, store) {
  el.innerHTML = `
    <h2>Regra de negócio</h2>
    <p class="rule-note" id="rule-note" hidden></p>
    <div class="rule-toolbar" role="toolbar" aria-label="Formatação">
      <button type="button" class="btn rule-tool" data-cmd="bold" aria-pressed="false" title="Negrito (Ctrl+B)"><strong>N</strong></button>
      <button type="button" class="btn rule-tool" data-cmd="italic" aria-pressed="false" title="Itálico (Ctrl+I)"><em>i</em></button>
      <button type="button" class="btn rule-tool" id="rule-insert-html">Inserir HTML</button>
    </div>
    <div class="rule-editor" id="rule-editor" contenteditable="true" role="textbox" aria-multiline="true"
      aria-label="Regra de negócio" data-placeholder="${RULE_PLACEHOLDER}"></div>`;
  const editor = el.querySelector('#rule-editor');
  const toolbar = el.querySelector('.rule-toolbar');
  let ownStep = false; // próximo "input" vira um passo próprio do desfazer (botões, colar, inserir)

  const tabId = () => store.project.activeTabId;
  const markEmpty = () => {
    const empty = !editor.textContent.trim() && !editor.querySelector('img, table, hr, li');
    editor.classList.toggle('is-empty', empty);
  };

  // Modo aluno: a regra é o enunciado do professor, só para leitura.
  function applyLock() {
    const locked = store.settings.studentMode;
    const note = el.querySelector('#rule-note');
    note.hidden = !locked;
    note.textContent = locked ? 'Enunciado do professor (só leitura)' : '';
    toolbar.hidden = locked;
    editor.setAttribute('contenteditable', String(!locked));
    editor.dataset.placeholder = locked ? RULE_EMPTY_STUDENT : RULE_PLACEHOLDER;
  }

  let shownRule = null; // última regra desenhada no editor
  function show(rule) {
    applyLock();
    if (rule === shownRule) return;
    shownRule = rule ?? '';
    editor.innerHTML = sanitizeHtml(shownRule);
    markEmpty();
  }

  function save() {
    if (store.settings.studentMode) return;
    const rule = sanitizeHtml(editor.innerHTML);
    const group = ownStep ? undefined : `regra:${tabId()}`;
    shownRule = rule; // o editor já mostra o que foi digitado
    store.update((d) => { d.rule = rule; }, { group });
    if (ownStep) { ownStep = false; store.endGroup(); }
    markEmpty();
  }

  // Executa um comando de edição como um passo próprio do desfazer.
  function command(name, value) {
    store.endGroup();
    ownStep = true;
    editor.focus();
    document.execCommand(name, false, value);
    if (ownStep) save(); // alguns comandos não disparam "input"
    syncTools();
  }

  function insertHtml(html) {
    const clean = sanitizeHtml(html);
    if (!clean) return;
    command('insertHTML', clean);
  }

  function syncTools() {
    for (const btn of toolbar.querySelectorAll('[data-cmd]')) {
      let on = false;
      try { on = document.queryCommandState(btn.dataset.cmd); } catch { /* sem suporte */ }
      btn.setAttribute('aria-pressed', String(on && editor.contains(document.getSelection()?.anchorNode)));
    }
  }

  editor.addEventListener('input', save);
  document.addEventListener('selectionchange', () => {
    const sel = document.getSelection();
    if (sel?.rangeCount && editor.contains(sel.anchorNode)) syncTools();
  });

  // Botões: mousedown sem tirar o foco do editor (mantém a seleção).
  toolbar.addEventListener('mousedown', (ev) => { if (ev.target.closest('[data-cmd]')) ev.preventDefault(); });
  for (const btn of toolbar.querySelectorAll('[data-cmd]')) {
    btn.addEventListener('click', () => command(btn.dataset.cmd));
  }

  // Colar e soltar: HTML com formatação de verdade é limpo; Markdown vira formatação;
  // o resto entra como texto. Nada chega ao editor sem passar pela limpeza.
  function insertTransfer(data) {
    const html = data.getData('text/html');
    const text = data.getData('text/plain');
    if (html && !htmlIsPlainish(html)) insertHtml(html);
    else if (looksLikeMarkdown(text)) insertHtml(markdownToHtml(text));
    else if (text) command('insertText', text);
  }

  editor.addEventListener('paste', (ev) => {
    const data = ev.clipboardData;
    if (!data || store.settings.studentMode) return;
    ev.preventDefault();
    insertTransfer(data);
  });

  editor.addEventListener('drop', (ev) => {
    ev.preventDefault();
    if (!ev.dataTransfer || store.settings.studentMode) return;
    // Cursor no ponto onde o conteúdo foi solto.
    const range = document.caretRangeFromPoint?.(ev.clientX, ev.clientY)
      ?? (() => {
        const pos = document.caretPositionFromPoint?.(ev.clientX, ev.clientY);
        if (!pos) return null;
        const r = document.createRange();
        r.setStart(pos.offsetNode, pos.offset);
        return r;
      })();
    editor.focus();
    if (range && editor.contains(range.startContainer)) {
      const sel = document.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
    }
    insertTransfer(ev.dataTransfer);
  });

  // Janela "Inserir HTML": mostra o texto todo da regra em HTML (sem formatação); o que for
  // salvo ali substitui a regra inteira, depois de limpo. É um passo próprio do desfazer.
  el.querySelector('#rule-insert-html').addEventListener('click', () => {
    const dialog = document.createElement('dialog');
    dialog.className = 'ask-dialog html-dialog';
    dialog.innerHTML = `<form method="dialog">
        <label for="html-code">HTML da regra de negócio</label>
        <textarea id="html-code" rows="14" spellcheck="false" autocomplete="off"
          placeholder="&lt;p&gt;Escreva ou cole o código HTML aqui&lt;/p&gt;"></textarea>
        <p class="hint">Este é o texto da regra em HTML. O que você salvar aqui substitui o texto todo.
        Scripts e outros códigos que executam são removidos; a formatação fica.</p>
        <div class="row">
          <button type="submit" class="btn btn-primary" value="save">Salvar</button>
          <button type="submit" class="btn" value="cancel">Cancelar</button>
        </div>
      </form>`;
    document.body.append(dialog);
    const area = dialog.querySelector('textarea');
    area.value = formatHtmlSource(sanitizeHtml(store.get().rule ?? ''));
    dialog.addEventListener('close', () => {
      const go = dialog.returnValue === 'save';
      const rule = sanitizeHtml(area.value);
      dialog.remove();
      if (!go || rule === sanitizeHtml(store.get().rule ?? '')) return;
      store.endGroup();
      store.update((d) => { d.rule = rule; });
      store.endGroup();
      shownRule = null;
      show(store.get().rule);
    });
    dialog.showModal();
    area.focus();
    area.setSelectionRange(0, 0);
    area.scrollTop = 0;
  });

  function refresh() {
    if (document.activeElement === editor) return; // não perde o cursor durante a digitação
    show(store.get().rule);
  }

  store.subscribe((reason) => {
    // A regra só muda pelo editor ou pelo histórico; mudanças no quadro não redesenham o editor.
    if (['tab', 'history', 'replace', 'project'].includes(reason)) refresh();
  });
  show(store.get().rule);

  return { refresh, editor };
}
