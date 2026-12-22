# Versão 4 — layout e edição em grupo: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Reorganizar a tela no estilo draw.io (barra de elementos à esquerda, menu Arquivo, botões play/inseto, modal de edição) e permitir seleção múltipla, copiar/recortar/colar, menu do botão direito e mudar o tamanho dos elementos.

**Architecture:** Funções puras novas em `model/` e `ui/geometry.js` (tamanho, colar, rótulo no meio), testadas com `node --test`; a interface reaproveita os módulos atuais e muda onde aparecem. Módulos novos de interface: `ui/selection.js` (seleção múltipla, retângulo, mover grupo), `ui/clipboard.js` (atalhos e área de transferência), `ui/context-menu.js`, `ui/element-dialog.js` (substitui `inspector.js`), `ui/layout.js` (barra esquerda, cabeçalho, painel lateral).

**Tech Stack:** JS puro em módulos ES, SVG, `node --test`, `build.mjs` (concatena na ordem `ORDER`; nomes de topo únicos entre arquivos).

**Spec:** `docs/superpowers/specs/2026-12-22-v4-layout-e-edicao-design.md`

## Global Constraints

- Sem dependências; saída continua um HTML único (`dist/diagrama-de-atividades.html`).
- Formato do projeto continua `version: 2`; `w`/`h` de nós são opcionais.
- Toda ação do usuário que muda o projeto passa por `store.update`/`updateProject` (entra no Ctrl+Z; Ctrl+Y refaz). Gestos de arraste usam `{ group, gesture: true }` + `store.gestureActive`.
- Atalhos não agem em campos de texto, com `dialog[open]` ou fora do modo `edit`.
- Textos da interface em português, iguais aos do spec.
- Módulo novo em `src/ui/` deve entrar em `ORDER` do `build.mjs` antes de `ui/app.js` e depois dos que ele importa.
- Commits atômicos direto no `main`.

## Review Focus

1. Colar numa aba que já tem círculo de saída: a saída não é colada, linhas para ela também não, aviso aparece (teste em Task 2).
2. Arquivo da v3 sem `w`/`h` abre e desenha igual; `w`/`h` absurdos (negativos, texto, enormes) são ajustados (teste em Task 1).
3. Ctrl+Z depois de colar, recortar, mover em grupo, apagar em grupo e redimensionar volta exatamente ao estado anterior num passo só (testes de store em Task 2 e conferência no navegador nas Tasks 3 e 4).
4. Ctrl+C/V com foco num campo do modal não copia elementos (conferência no navegador, Task 4).
5. Espaço+arrastar não digita espaço em campos nem rola a página; soltar espaço no meio do arraste encerra o movimento do quadro (conferência no navegador, Task 4).

---

### Task 1: Tamanho dos elementos e rótulo no meio (funções puras)

**Files:**
- Modify: `src/ui/geometry.js`, `src/model/project.js`
- Test: `tests/geometry.test.js`, `tests/project.test.js`

**Interfaces:**
- Produces:
  - `NODE_LIMITS` (geometry): `{ start:{min:36,max:96}, end:{min:36,max:96}, action:{minW:160,minH:56,maxW:480,maxH:320}, decision:{minW:140,minH:80,maxW:480,maxH:320} }`
  - `clampSize(type, w, h) → { w, h }` (geometry): limita; círculos usam `max(w,h)` para os dois; não finito → padrão.
  - `nodeSize(node)` passa a usar `node.w`/`node.h` (via `clampSize`) quando existirem.
  - `resizeNode(node, corner, point) → { x, y, w, h }` (geometry): `corner ∈ 'nw'|'ne'|'sw'|'se'`; canto oposto parado; `w`/`h` arredondados a 12 e limitados por `clampSize`; `x`/`y` (centro) recalculados a partir do canto parado.
  - `computeRoutes` grava `labelAt = pointAlong(points, 0.5)`.
  - `normalizeNode` (project): mantém `w`/`h` só se ambos forem números finitos, já limitados por `clampSize`; senão remove.

- [ ] **Step 1: Testes que falham** em `tests/geometry.test.js`:
  - `nodeSize usa w/h do nó`: ação `{w:240,h:96}` → `{w:240,h:96}`; sem `w/h` → `{w:160,h:56}`.
  - `clampSize limita e deixa círculos redondos`: `clampSize('action',10,10)` → `{w:160,h:56}`; `clampSize('action',999,999)` → `{w:480,h:320}`; `clampSize('start',60,40)` → `{w:60,h:60}`; `clampSize('decision',NaN,90)` → `{w:140,h:90}`.
  - `resizeNode mantém o canto oposto`: ação centro (0,0) padrão, `resizeNode(n,'se',{x:160,y:60})` → `{w:240,h:84,x:40,y:14}` (canto nw continua em (-80,-28)).
  - `resizeNode não passa do mínimo`: puxar `se` para (0,0) → `w:160,h:56` e centro igual ao original.
  - `rótulo fica no meio da linha`: losango em (0,0) e ação em (0,300); `labelAt` = meio do comprimento da rota (para rota reta: y = (40 + 272)/2 = 156).
  - Em `tests/project.test.js`: `w/h inválidos são removidos e grandes são limitados` (`w:'x'` → sem `w`/`h`; `w:9999,h:9999` em ação → 480/320); `w/h sobrevivem ao salvar e abrir`.
- [ ] **Step 2:** `npm test` → falham (funções inexistentes / rótulo perto do losango).
- [ ] **Step 3:** Implementar as interfaces acima. `LABEL_OFFSET` e `labelPoint` saem.
- [ ] **Step 4:** `npm test` → tudo passa.
- [ ] **Step 5:** Commit `feat: elementos com tamanho próprio e rótulo true/false no meio da linha`.

### Task 2: Seleção múltipla, colar e apagar em grupo (modelo e store)

**Files:**
- Modify: `src/ui/store.js`, `src/model/diagram.js`
- Test: `tests/store.test.js`, `tests/diagram.test.js`

**Interfaces:**
- Produces:
  - `store.selection = { nodeIds: string[], edgeId: string|null }`; `setSelection({ nodeIds?, nodeId?, edgeId? })` (`nodeId` vira `[nodeId]`; seleção de linha limpa nós e vice-versa); getter `store.selectedNodeId` = único id quando `nodeIds.length === 1`, senão `null`. `restore` limpa a seleção.
  - `removeNodes(d, ids)` (diagram): remove nós e linhas ligadas.
  - `copyNodes(d, ids) → { nodes, edges }` (diagram): cópias profundas dos nós e das linhas com as duas pontas dentro de `ids`.
  - `pasteClip(d, clip, { dx, dy }) → { nodeIds, skippedEnd }` (diagram): ids novos via `nextId` (únicos na aba), linhas remapeadas (mantêm `label`, `fromSide`, `toSide`; `mid` desloca junto com `dx` ou `dy` conforme o eixo não é conhecido → remover `mid`), posições somadas a `dx/dy`; se a aba já tem `end`, o `end` do clip e as linhas dele são ignorados e `skippedEnd = true`.
  - `clipBounds(clip) → { minX, minY }` (diagram): canto superior esquerdo do grupo (usa `x - (w??padrão)/2`; padrão via constante local para não depender de `ui/`).
- Consumes: Task 1 (nada direto).

- [ ] **Step 1: Testes que falham**:
  - store: `setSelection com nodeId vira lista`, `selecionar linha limpa nós`, `selectedNodeId só com um nó`, ajustar o teste existente da linha 141 para `{ nodeIds: [], edgeId: null }`.
  - store: `apagar vários é um passo de desfazer` (3 nós, `update(d => removeNodes(d,[a,b]))`, `undo` → 3 nós).
  - diagram: `copyNodes leva só linhas internas`; `pasteClip cria ids novos e desloca`; `pasteClip não cola segunda saída nem as linhas dela` (`skippedEnd === true`); `pasteClip cola entrada repetida`; `pasteClip mantém label e lados` e remove `mid`.
- [ ] **Step 2:** `npm test` → falham.
- [ ] **Step 3:** Implementar. Trocar os usos antigos: `connect.js:203` → `setSelection({ nodeId })` continua válido; `app.js:121` usa `store.selection.nodeIds.length || store.selection.edgeId`; `canvas.js`/`inspector.js` passam a ler `nodeIds`/`selectedNodeId` (canvas: classe `selected` para cada id da lista; Delete usa `removeNodes`).
- [ ] **Step 4:** `npm test` → passa; `node build.mjs` e abrir o HTML: selecionar, apagar e Ctrl+Z ainda funcionam.
- [ ] **Step 5:** Commit `feat: seleção de vários elementos e colagem no modelo`.

### Task 3: Interações do quadro — Ctrl+clique, retângulo, mover grupo, mover o quadro, redimensionar

**Files:**
- Create: `src/ui/selection.js` (lógica do retângulo e do grupo, partes puras exportadas)
- Modify: `src/ui/canvas.js`, `src/ui/styles.css`, `build.mjs` (ORDER: `ui/selection.js` antes de `ui/canvas.js`)
- Test: `tests/geometry.test.js` (função pura do retângulo)

**Interfaces:**
- Produces:
  - `nodesInRect(nodes, rect) → string[]` (selection.js): ids dos nós cuja caixa (`nodeSize`) toca `rect = {x1,y1,x2,y2}` (aceita cantos em qualquer ordem).
  - Canvas: `pointerdown` em nó → se Ctrl/Cmd: alterna na seleção; senão, se o nó não está selecionado, seleção = só ele. Arraste move todos os selecionados (grupo `move:<ids ordenados>`, gesto). Clique sem mover num nó sem Ctrl → seleção = só ele e dispara `canvas.onNodeClick(id)` (callback que a Task 6 liga ao modal).
  - Fundo: botão esquerdo sem espaço → retângulo (`rect.marquee` no `overlayLayer`), ao soltar `setSelection({ nodeIds: nodesInRect(...) })` (com Ctrl soma à seleção atual); clique sem mover limpa. Botão do meio, ou espaço pressionado → move o quadro (cursor `grab`). Espaço é ignorado quando o foco está num campo; `preventDefault` só com o foco no quadro/corpo.
  - Redimensionar: com `selectedNodeId` e modo editar, 4 `rect.resize` (data-corner) nos cantos do nó no `toolsLayer`; arraste chama `resizeNode` e `store.update(..., { group: 'resize:<id>', gesture: true })`.
  - Texto: ação quebra o código em linhas de `floor((w-20)/8.4)` caracteres, até `floor((h-30)/18)` linhas (última com "…"); condição limita a `floor((w-40)/8.4)` caracteres. Formas usam `w`/`h` reais (rect, polygon, círculo `r = w/2`, alças nas portas).
  - Esc limpa a seleção.
- [ ] **Step 1: Teste que falha**: `nodesInRect pega quem toca o retângulo` (dois nós, retângulo cobrindo só a borda de um → só ele; cantos invertidos dão o mesmo resultado).
- [ ] **Step 2:** `npm test` → falha.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** `npm test` passa; build; no navegador: retângulo seleciona 2 nós, arrastar move os dois e Ctrl+Z volta num passo; Ctrl+clique alterna; espaço+arrastar e botão do meio movem o quadro; puxar canto aumenta a ação, o texto quebra, as linhas se ajustam, Ctrl+Z volta; Review Focus 5.
- [ ] **Step 5:** Commit `feat: selecionar com retângulo, mover em grupo e mudar o tamanho dos elementos`.

### Task 4: Copiar, recortar, colar e menu do botão direito

**Files:**
- Create: `src/ui/clipboard.js`, `src/ui/context-menu.js`
- Modify: `src/ui/app.js`, `src/ui/styles.css`, `build.mjs`

**Interfaces:**
- Consumes: Task 2 (`copyNodes`, `pasteClip`, `clipBounds`, `removeNodes`, `store.selection`).
- Produces:
  - `createClipboard(store, canvas) → { copy(), cut(), paste(at?), hasContent() }`: `copy` guarda `copyNodes` da seleção (nada se vazia); `cut` = copy + `removeNodes` num passo; `paste()` desloca `24·n` (n = colagens seguidas desde o último copy); `paste(at)` posiciona `clipBounds` no ponto `at` (coordenadas do quadro, arredondadas a 12); seleciona os colados; `skippedEnd` → toast "Esta aba já tem um círculo de saída; ele não foi colado".
  - Atalhos Ctrl/Cmd + C, X, V, A (selecionar tudo) no `document`, com as mesmas exclusões do desfazer (campos, `dialog[open]`, modo ≠ editar).
  - `installContextMenu(canvas, store, clipboard)`: `contextmenu` no quadro → `preventDefault` e menu `.context-menu` na posição do mouse. Itens e atalhos conforme o spec (elemento: Copiar Ctrl+C, Recortar Ctrl+X, Colar Ctrl+V, Excluir Del; linha: Trocar true/false, Voltar ao automático, Excluir; fundo: Colar, Selecionar tudo Ctrl+A). Clique com o direito num nó fora da seleção → seleção = só ele. Fecha com Esc, clique fora, rolar, trocar de aba. Não abre fora do modo editar.
  - "Trocar true/false": troca `label` entre as duas saídas do losango (ou da única) num passo.
- [ ] **Step 1:** Sem teste automático novo além dos da Task 2 (lógica pura já coberta); escrever no ledger a lista de conferências do Step 4.
- [ ] **Step 2:** Implementar.
- [ ] **Step 3:** `npm test` e build.
- [ ] **Step 4:** No navegador: copiar 2 nós ligados, colar na mesma aba e em outra aba (linha vem junto, ids novos); recortar + Ctrl+Z; colar duas vezes desloca 24 e 48; colar um fluxo com saída numa aba que já tem saída mostra o aviso; menu do botão direito em nó, linha e fundo; Trocar true/false; Review Focus 3 e 4.
- [ ] **Step 5:** Commit `feat: copiar, recortar e colar elementos, também pelo botão direito`.

### Task 5: Modal de edição do elemento

**Files:**
- Create: `src/ui/element-dialog.js` (a partir de `inspector.js`, que é removido)
- Modify: `src/ui/app.js`, `src/ui/template.html`, `src/ui/styles.css`, `build.mjs` (troca `ui/inspector.js` por `ui/element-dialog.js`)

**Interfaces:**
- Consumes: `canvas.onNodeClick` (Task 3).
- Produces: `createElementDialog(store) → { open(nodeId), close() }`. `<dialog class="element-dialog">` com o mesmo visual de `.ask-dialog`; conteúdo = formulário atual por tipo + problemas do elemento + "Excluir elemento" (`confirmingButton`) + "Fechar". Esc/clique fora/Fechar fecham. Não abre fora do modo editar; fecha se o nó deixar de existir (desfazer, troca de aba). Opções de linha (Voltar ao automático) saem daqui e ficam no menu do botão direito (Task 4).
  - "Lembretes" (variáveis sem acento etc.) vão para o texto de `#board-help`.
- [ ] **Step 1:** Implementar (sem lógica pura nova).
- [ ] **Step 2:** `npm test` e build.
- [ ] **Step 3:** No navegador: clicar numa ação abre o modal centralizado; digitar muda o quadro na hora; Ctrl+Z com o foco no campo desfaz o texto do campo; fechar e Ctrl+Z desfaz a digitação num passo; arrastar não abre; Ctrl+clique não abre; durante a execução não abre; círculo abre com explicação e Excluir.
- [ ] **Step 4:** Commit `feat: edição do elemento num modal no centro da tela`.

### Task 6: Barra de elementos à esquerda, cabeçalho e menu Arquivo

**Files:**
- Create: `src/ui/layout.js`
- Modify: `src/ui/template.html`, `src/ui/styles.css`, `src/ui/export.js` (`installFileActions` monta o menu), `src/ui/app.js`, `src/ui/connect.js` (botões true/false), `build.mjs`

**Interfaces:**
- Produces:
  - `installPalette(el)`: barra `.palette-bar` com botão recolher (`aria-expanded`), estado em `localStorage['diagrama.paletteCollapsed']`; itens `[data-add]` com `data-tip` (textos do spec) e tooltip `.tip` aos 600 ms de hover/foco, some ao sair/clicar.
  - Cabeçalho: `#file-menu` (botão "Arquivo ▾" + lista: Salvar projeto (Ctrl+S), Novo projeto, Abrir projeto, Trazer abas) abre por clique ou hover, fecha ao sair/Esc/clique fora, não fecha com confirmação pendente; `#file-export` ao lado; depois Desfazer, Refazer, Mostrar setas; à direita `#btn-run-panel` (▶ Executar) e `#btn-scenarios-panel` (inseto, Cenários) grandes e o título.
  - Ctrl/Cmd+S → `saveProject` com `preventDefault` (vale até dentro de campos).
  - Menu true/false ao ligar: botão `true` com classe `btn-true` (borda verde), `false` com `btn-false` (borda vermelha), cores das linhas.
- [ ] **Step 1:** Implementar.
- [ ] **Step 2:** `npm test` (inclui `build.test.js`) e build.
- [ ] **Step 3:** No navegador: recolher/abrir a barra e recarregar mantém o estado; tooltip aparece e some; menu Arquivo abre por hover e por clique; Novo projeto com 2 cliques dentro do menu; Ctrl+S salva; título à direita; botões true/false com bordas.
- [ ] **Step 4:** Commit `feat: barra de elementos à esquerda e menu Arquivo no cabeçalho`.

### Task 7: Painel de Executar/Cenários e destaque da saída

**Files:**
- Modify: `src/ui/layout.js`, `src/ui/template.html`, `src/ui/runner.js`, `src/ui/scenarios-panel.js`, `src/ui/app.js`, `src/ui/styles.css`
- Test: `tests/export.test.js` ou novo `tests/layout.test.js` (função pura de largura)

**Interfaces:**
- Produces:
  - `clampPanelWidth(width, windowWidth) → number` (layout.js): entre 280 e `min(640, 0.6·windowWidth)`; não finito → 340.
  - `createSidePanel(el) → { show(name|null), toggle(name), current }`: painel fechado ao iniciar; um aberto por vez; botões do cabeçalho com `aria-pressed`; alça `.panel-resizer` na borda esquerda (pointer drag) grava `localStorage['diagrama.panelWidth']`. `selectTab(name)` usado por runner/cenários passa a ser `sidePanel.show(name)`; as abas internas e o painel "Elemento" somem.
  - Runner: ordem dos blocos conforme o spec; `#run-output` em `.output-console` (fundo escuro, mono 16 px, "›"); cada `li` novo recebe `.fresh` (animação 600 ms, desligada com `prefers-reduced-motion`). Ao terminar com saída, `#output-card` no canto inferior direito do quadro com "Saída do programa", últimas 5 linhas e botão ×; some ao editar (`diagram`), ao executar de novo ou ×.
- [ ] **Step 1: Teste que falha**: `clampPanelWidth respeita mínimo, máximo e janela pequena` (`(100,1920)`→280, `(900,1920)`→640, `(500,800)`→480, `(NaN,1920)`→340).
- [ ] **Step 2:** `npm test` → falha.
- [ ] **Step 3:** Implementar.
- [ ] **Step 4:** `npm test` passa; build; no navegador: ▶ abre/fecha, inseto abre cenários, executar cenário abre Executar; puxar a borda respeita limites e recarregar mantém; executar "Maior de idade" mostra a saída no console escuro e o cartão no quadro; editar some o cartão.
- [ ] **Step 5:** Commit `feat: painéis de executar e cenários pelos botões do topo, com largura ajustável e saída em destaque`.

### Task 8: Documentação e exemplo

**Files:**
- Modify: `README.md`, `docs/pendencias.md`

- [ ] **Step 1:** README: novos atalhos (Ctrl+C/X/V/A, Ctrl+S, Delete, Esc, espaço+arrastar, botão do meio), barra lateral, menu Arquivo, modal, tamanho.
- [ ] **Step 2:** `npm test`, `node build.mjs`, gerar `dist/exemplos.html` (`node <scratchpad>/gerar-exemplo.mjs "$PWD"`).
- [ ] **Step 3:** Commit `docs: versão 4 no README`.
