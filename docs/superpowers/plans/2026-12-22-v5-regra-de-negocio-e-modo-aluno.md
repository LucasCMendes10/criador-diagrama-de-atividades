# Versão 5 — regra de negócio e modo aluno: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Cada aba ganha uma regra de negócio editada num editor formatado (negrito, itálico, Inserir HTML, Markdown colado), e a exportação em HTML ganha o modo aluno, que trava regra e cenários.

**Architecture:** Duas peças puras e testadas em Node: `src/rule/markdown.js` (Markdown → HTML) e `src/rule/sanitize.js` (limpeza por lista de permitidos, sobre uma árvore no formato do DOM; o navegador faz a leitura do HTML). A interface ganha `src/ui/rule-panel.js` (terceiro painel com o editor `contenteditable`). O modo aluno é `settings.studentMode`, lido pelos painéis, pelas abas e pelo menu Arquivo.

**Tech Stack:** JS puro (módulos ES), `contenteditable` + `document.execCommand` para negrito/itálico/inserir, `node --test`, `build.mjs` (ORDER; nomes de topo únicos entre arquivos).

**Spec:** `docs/superpowers/specs/2026-12-22-v5-regra-de-negocio-e-modo-aluno-design.md`

## Global Constraints

- Sem dependências; HTML único offline.
- Formato `version: 2`; `tab.rule` (string) e `settings.studentMode` (booleano, padrão `false`) opcionais ao abrir.
- Nada da regra chega ao DOM sem passar por `sanitizeHtml`.
- Toda mudança feita pelo usuário passa por `store.update`/`updateProject` (Ctrl+Z / Ctrl+Y).
- Textos da interface iguais aos do spec ("Regra de negócio", "Inserir HTML", "Modo aluno: regra de negócio e cenários só para leitura", "Enunciado do professor (só leitura)", "Cenários definidos pelo professor", "O professor não escreveu a regra de negócio deste exercício.", "Descreva a regra de negócio que este diagrama representa.").
- Módulo novo entra em `ORDER` do `build.mjs`: `rule/markdown.js` e `rule/sanitize.js` depois de `model/project.js`; `ui/rule-panel.js` antes de `ui/app.js`.
- Commits atômicos direto no `main`.

## Review Focus

1. HTML malicioso colado ou inserido (`<img src=x onerror=…>`, `<a href="javascript:…">`, `<svg><script>`, `style="background:url(…)"`, `<iframe>`) não executa nada e não sobra atributo perigoso (testes na Task 3; conferência no navegador na Task 4).
2. Arquivo da v4 (sem `rule` e sem `studentMode`) abre igual, com regra vazia e modo normal (teste na Task 1).
3. No modo aluno, nenhum caminho altera regra ou cenários: botões, teclado (Delete/Ctrl+X não mexem em cenários), menu das abas, duplo clique na aba, "Trazer abas" (conferência no navegador na Task 5).
4. Salvar no modo aluno grava `studentMode: true`; exportar de novo um arquivo do aluno mantém o modo (teste na Task 1 para `subsetProject`; conferência na Task 5).
5. Colar Markdown do VS Code (HTML só com `div/span/br` e estilos) converte; colar de uma página com negrito real mantém o HTML limpo (teste de `isPlainishHtml` na Task 3; conferência na Task 4).

---

### Task 1: Modelo — regra por aba e modo aluno

**Files:**
- Modify: `src/model/project.js`
- Test: `tests/project.test.js`

**Interfaces:**
- Produces:
  - `createTab` cria `rule: ''`. `normalizeTab` grava `rule: asText(tab.rule)`.
  - `PROJECT_SETTINGS = { showArrows: true, useForm: true, studentMode: false }` (o laço de leitura de booleanos já cobre).
  - `subsetProject(p, tabIds, { studentMode } = {})`: `settings.studentMode = studentMode ?? p.settings.studentMode` — um projeto já em modo aluno nunca sai dele (`p.settings.studentMode || studentMode`).
  - `duplicateTab` e `mergeTabs` já clonam a aba inteira (regra vai junto) — só testar.

- [ ] **Step 1: Testes que falham** (`tests/project.test.js`): `aba nova começa com regra vazia`; `arquivo sem regra nem modo aluno abre com regra vazia e modo normal`; `regra sobrevive a salvar e abrir`; `regra não-texto vira texto`; `studentMode sobrevive a salvar e abrir`; `subsetProject liga o modo aluno`; `subsetProject de projeto em modo aluno continua em modo aluno mesmo sem pedir`; `duplicar e trazer abas levam a regra`.
- [ ] **Step 2:** `npm test` → falham.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** `npm test` → passa.
- [ ] **Step 5:** Commit `feat: regra de negócio por aba e modo aluno no projeto`.

### Task 2: Markdown → HTML

**Files:**
- Create: `src/rule/markdown.js`
- Test: `tests/markdown.test.js`

**Interfaces:**
- Produces:
  - `looksLikeMarkdown(text) → boolean`: verdadeiro se alguma linha começa com `#`, `- `, `* `, `1. `, `> `, ```` ``` ````, ou se há `**…**`, `` `…` `` ou `[…](…)`.
  - `markdownToHtml(text) → string`: blocos (títulos `#`–`###` → `h1`–`h3`; listas `-`/`*` → `ul`, `1.` → `ol`; `>` → `blockquote`; ```` ``` ```` → `pre><code`; linha em branco separa `p`; quebra simples vira `<br>`) e, dentro, inline (`**x**` → `strong`, `*x*`/`_x_` → `em`, `` `x` `` → `code`, `[t](u)` → `a href`). Todo texto é escapado (`& < > "`) antes de aplicar marcas; dentro de código não aplica marcas.

- [ ] **Step 1: Testes que falham**: `título e parágrafo` (`'# Média\n\nCalcule a média'` → `'<h1>Média</h1><p>Calcule a média</p>'`); `negrito, itálico e código inline`; `lista com - e numerada`; `citação`; `bloco de código não aplica marcas` (```` ```\n**x**\n``` ```` → `<pre><code>**x**</code></pre>`); `link`; `texto com < é escapado` (`'a < b'` → `'<p>a &lt; b</p>'`); `looksLikeMarkdown` verdadeiro para `'**x**'` e `'- item'`, falso para `'idade maior que 18'`.
- [ ] **Step 2:** `npm test` → falha.
- [ ] **Step 3:** Implementar; adicionar `rule/markdown.js` ao ORDER.
- [ ] **Step 4:** `npm test` → passa; `node build.mjs` ok.
- [ ] **Step 5:** Commit `feat: converter Markdown colado em texto formatado`.

### Task 3: Limpeza do HTML

**Files:**
- Create: `src/rule/sanitize.js`
- Test: `tests/sanitize.test.js`

**Interfaces:**
- Produces:
  - `ALLOWED_TAGS`, `DROP_WITH_CONTENT` (listas do spec).
  - `safeUrl(url, kind) → string|null`: `kind 'link'` aceita `http:`, `https:`, `mailto:`; `kind 'image'` aceita `https:` e `data:image/(png|jpeg|gif|webp);`. Ignora maiúsculas e espaços/controles no começo (`' JaVa\tscript:'` recusado).
  - `cleanStyle(style) → string`: mantém só `color, background-color, font-weight, font-style, text-decoration, text-align, font-size` (font-size só `px|em|rem|%`); descarta valor com `url(`, `expression`, `\` ou `;` embutido.
  - `sanitizeTree(node) → string`: recebe um nó no formato do DOM (`nodeType` 1/3, `tagName`, `attributes` como lista de `{name,value}`, `childNodes`, `nodeValue`) e devolve HTML limpo, com texto escapado. Etiqueta fora da lista: some, fica o conteúdo; `DROP_WITH_CONTENT`: some com o conteúdo. `a` ganha `target="_blank" rel="noopener noreferrer"`.
  - `sanitizeHtml(html) → string` (só no navegador): lê com `<template>` e chama `sanitizeTree(template.content)`.
  - `isPlainishHtml(node) → boolean`: verdadeiro se a árvore só tem `div, span, p, br, pre, code, meta, style` (o HTML que editores de código colocam).
- [ ] **Step 1: Testes que falham** (com um ajudante `el(tag, attrs, ...children)` / `txt(s)` que monta a árvore falsa): `mantém formatação permitida`; `remove script com conteúdo`; `remove onerror e javascript:` (`img onerror` → sem atributo; `a href="javascript:alert(1)"` → `<a>` sem href); `image data svg é recusada`; `style perigoso é limpo` (`'color:red;background:url(x)'` → `'color:red'`); `font-size só com unidade permitida`; `etiqueta desconhecida some e o texto fica` (`<custom>oi</custom>` → `oi`); `texto é escapado`; `links ganham target e rel`; `safeUrl recusa javascript com espaços e maiúsculas`; `isPlainishHtml verdadeiro para div/span com estilo e falso com strong`.
- [ ] **Step 2:** `npm test` → falha.
- [ ] **Step 3:** Implementar; adicionar `rule/sanitize.js` ao ORDER.
- [ ] **Step 4:** `npm test` → passa; build ok.
- [ ] **Step 5:** Commit `feat: limpeza do HTML da regra de negócio`.

### Task 4: Painel e editor da regra de negócio

**Files:**
- Create: `src/ui/rule-panel.js`
- Modify: `src/ui/template.html` (botão `#btn-rule-panel` à esquerda de Executar, com ícone de documento e `<span>Regra de negócio</span>`; `<section class="panel" id="panel-rule" data-panel="rule">`), `src/ui/app.js` (passa `rule` para `createSidePanel`; cria o painel), `src/ui/styles.css`, `build.mjs`

**Interfaces:**
- Consumes: `sanitizeHtml`, `isPlainishHtml` (Task 3); `markdownToHtml`, `looksLikeMarkdown` (Task 2); `tab.rule` (Task 1).
- Produces: `createRulePanel(el, store) → { refresh() }`.
  - Barra: botões **N** (`execCommand('bold')`), **I** (`'italic'`), **Inserir HTML**; `aria-pressed` pelo `queryCommandState`. Ctrl+B/Ctrl+I funcionam nativamente.
  - Editor `.rule-editor[contenteditable]`, com `data-placeholder` (dica do spec mostrada por CSS quando vazio).
  - `input` → `store.update(d => { d.rule = sanitizeHtml(editor.innerHTML) }, { group: 'regra:<tabId>' })`. A regra é guardada na aba ativa (`store.get()` devolve a aba).
  - Botões N/I, colar e Inserir HTML: `store.endGroup()` antes e depois, para serem passos próprios.
  - `paste`: `preventDefault`; se há `text/html` e não `isPlainishHtml` → insere `sanitizeHtml(html)`; senão, se `looksLikeMarkdown(text)` → insere `sanitizeHtml(markdownToHtml(text))`; senão insere o texto puro (`insertText`).
  - Inserir HTML: `<dialog class="ask-dialog html-dialog">` com `<textarea>` (fonte de código, 10 linhas), **Inserir**/**Cancelar**; guarda a seleção do editor antes de abrir e a restaura; sem seleção no editor, insere no fim. Insere com `execCommand('insertHTML', false, sanitizeHtml(code))`.
  - Ao trocar de aba / desfazer / abrir projeto (`tab`, `history`, `replace`, `project`): `editor.innerHTML = sanitizeHtml(rule)` só se o conteúdo mudou e o editor não está com o foco (para não perder o cursor durante a digitação).
  - Modo de execução: editor continua editável (a regra não interfere na execução).
- [ ] **Step 1:** Implementar (lógica pura já coberta nas Tasks 2–3).
- [ ] **Step 2:** `npm test` e build.
- [ ] **Step 3:** No navegador: botão abre/fecha o painel; negrito/itálico pelos botões e por Ctrl+B; colar Markdown (com e sem HTML trivial) converte; colar HTML com `<img src=x onerror=…>` e `<script>` não executa (sem alerta, `window` intacto) e some; Inserir HTML com tabela insere no cursor; trocar de aba mostra a regra da outra; Ctrl+Z fora do editor desfaz a regra; salvar e abrir mantém; Review Focus 1 e 5.
- [ ] **Step 4:** Commit `feat: painel da regra de negócio com editor formatado`.

### Task 5: Modo aluno

**Files:**
- Modify: `src/ui/export.js` (caixa na janela de Exportar; `exportTabs(..., { studentMode })`; menu Arquivo desliga "Trazer abas"), `src/ui/scenarios-panel.js`, `src/ui/tabs-bar.js`, `src/ui/rule-panel.js`, `src/ui/app.js`, `src/ui/styles.css`

**Interfaces:**
- Consumes: `subsetProject(p, ids, { studentMode })` (Task 1); `createRulePanel` (Task 4); `sidePanel.show` (v4).
- Produces:
  - Exportar: `<label class="check" id="export-student"><input type="checkbox" name="student"> Modo aluno: regra de negócio e cenários só para leitura</label>`, escondida quando o formato não é HTML; marcada e `disabled` se `store.settings.studentMode`.
  - `const locked = () => store.settings.studentMode` usado por:
    - painel da regra: sem barra, `contenteditable=false`, aviso "Enunciado do professor (só leitura)"; regra vazia mostra "O professor não escreveu a regra de negócio deste exercício.";
    - cenários: sem "Novo cenário", "Editar", "Excluir"; aviso "Cenários definidos pelo professor";
    - abas: sem "+", sem duplo clique para renomear, sem o botão "⋯";
    - menu Arquivo: "Trazer abas" `disabled`.
  - Ao iniciar e no evento `replace`: se `locked()`, `sidePanel.show('rule')`. Painéis re-renderizam em `replace`/`history`.
- [ ] **Step 1:** Implementar.
- [ ] **Step 2:** `npm test` e build.
- [ ] **Step 3:** No navegador: exportar em modo aluno, abrir o arquivo: painel da regra aberto e só leitura; cenários só com Executar/Executar todos; abas travadas; Trazer abas desligado; diagrama editável; Salvar (com `showSaveFilePicker` simulado) grava `studentMode: true`; exportar de novo mantém a caixa marcada e travada; Ctrl+Z não destrava; Review Focus 2, 3 e 4.
- [ ] **Step 4:** Commit `feat: exportar em modo aluno com regra e cenários travados`.

### Task 6: Documentação e exemplos

**Files:**
- Modify: `README.md`, `scripts/gerar-exemplos.mjs`

- [ ] **Step 1:** README: seção "Regra de negócio" (editor, Inserir HTML, Markdown colado, o que é limpo) e "Modo aluno" (o que trava, que a trava é da tela, guardar o original); formato com `rule` e `studentMode`.
- [ ] **Step 2:** Gerador de exemplos: uma regra curta em cada aba (com negrito e lista).
- [ ] **Step 3:** `npm test`, `node build.mjs`, `node scripts/gerar-exemplos.mjs`.
- [ ] **Step 4:** Commit `docs: regra de negócio e modo aluno no README e nos exemplos`.
