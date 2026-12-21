# Versão 3 (ajustes de uso, linhas editáveis, desfazer) — Plano de Implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Aplicar os ajustes de uso da v3: desfazer/refazer de tudo, diagrama novo vazio, linhas com lados escolhidos e trecho do meio ajustável, SVG fiel, salvar no mesmo arquivo, pergunta centralizada e melhorias visuais.

**Architecture:** O histórico (desfazer/refazer) vive na loja (`src/ui/store.js`, testável em Node): cada mudança guarda antes uma cópia do projeto e do arquivo aberto. O roteamento (`src/ui/geometry.js`) passa a respeitar `fromSide`/`toSide`/`mid` das linhas. O restante é interface sobre essas duas peças.

**Tech Stack:** JavaScript puro + SVG, Node 22 (`node --test`), build por concatenação. Sem dependências. File System Access API (Chrome/Edge) com volta para download.

**Spec:** `docs/superpowers/specs/2026-12-21-v3-ajustes-de-uso-design.md` (bases v1 e v2 em `docs/superpowers/specs/`)

## Global Constraints

- Regras de build: imports em uma linha, `export` só na declaração, nomes de nível superior únicos entre os arquivos de `src/`.
- Formato continua `version: 2`; linhas ganham campos opcionais `fromSide`, `toSide` (`'top'|'right'|'bottom'|'left'`) e `mid` (número).
- Histórico: até **100** passos; passos com o mesmo agrupamento e menos de **1000 ms** entre si viram um só; não funciona com `mode === 'run'`.
- Atalhos (decisão do usuário): **Ctrl+Z desfaz** e **Ctrl+Y refaz** (Cmd no Mac); ignorados com foco em `input`, `textarea` ou `select`.
- Confirmação de exclusão: primeiro clique mostra "Clique de novo para excluir" por **3 s**; segundo exclui.
- Mensagens e interface em português do Brasil.
- Execução direta na `main`, commits atômicos.

## Review Focus

1. **Desfazer um "Abrir projeto" e depois "Salvar"** → grava no arquivo que estava aberto antes, nunca por cima do arquivo aberto depois. Teste na Task 1.
2. **Arraste longo (mais de 1 s parado no meio do arraste)** → continua sendo um passo só de desfazer. Teste na Task 1 (agrupamento explícito por gesto).
3. **Linha com `mid` cujo formato muda para reta ou "L"** depois de mover um elemento → rota em ângulo reto válida, `mid` ignorado. Teste na Task 3.
4. **Cancelar a janela "Salvar como"/"Abrir" do navegador** → nada acontece, nenhum aviso de erro. Verificação na Task 8.
5. **Ctrl+Z com uma ligação em andamento ou durante a execução** → ligação cancelada; durante a execução, nada muda. Teste na Task 1 (modo run) e verificação na Task 5.

---

### Task 1: Histórico de desfazer/refazer na loja

**Files:**
- Modify: `src/ui/store.js`
- Test: `tests/store.test.js`

**Interfaces:**
- Produces:
  - `store.update(fn, opts?: { group?: string })`, `store.updateProject(fn, opts?: { group?: string })`, `store.replace(next, opts?: { fileHandle?: any })` — todos registram um passo de histórico antes de mudar.
  - `store.undo(): boolean`, `store.redo(): boolean`, `store.canUndo: boolean`, `store.canRedo: boolean` (getters).
  - `store.endGroup(): void` — encerra o agrupamento atual (próxima mudança com o mesmo `group` vira passo novo). Usado ao soltar o mouse num arraste.
  - `store.fileHandle` (arquivo aberto para "Salvar"; `null` sem arquivo) e `store.setFileHandle(handle): void` (não entra no histórico).
  - Novo motivo de evento: `'history'` (desfazer/refazer); ouvintes o tratam como `'tab'` (redesenhar tudo), sem limpar caches por aba.
  - Passo = `{ project: <cópia profunda>, fileHandle }`. Agrupamento: mudança com `group` igual ao do passo anterior, sem `endGroup()` no meio e a menos de 1000 ms da anterior, não cria passo novo. `replace` nunca agrupa. Nova mudança apaga a pilha de refazer. Máximo 100 passos (descarta os mais antigos). Undo/redo ignorados com `mode === 'run'`. Desfazer/refazer limpa a seleção.
- [ ] **Step 1: Testes que falham** (`tests/store.test.js`):
  - `update` → `canUndo` true; `undo()` volta os nós anteriores e emite `'history'`; `redo()` reaplica.
  - duas `update` com `group: 'texto:n1'` seguidas → um `undo()` volta ao estado antes das duas.
  - mesmo `group` com `endGroup()` no meio → dois passos (Review Focus 2).
  - mesmo `group` com relógio avançado 1500 ms (injetar `now` via `createStore(project, { now: () => t })`) → dois passos.
  - `setActiveTab` e `setSelection` não criam passo.
  - mudança feita na aba B e depois troca para a A: `undo()` volta com `activeTabId` = B.
  - 105 mudanças sem grupo → só 100 desfazimentos possíveis.
  - nova mudança depois de `undo()` → `canRedo` false.
  - `replace(projB, { fileHandle: 'B' })` depois de `setFileHandle('A')`: `fileHandle === 'B'`; `undo()` → projeto anterior e `fileHandle === 'A'` (Review Focus 1).
  - com `setMode('run')`: `undo()` retorna false e nada muda (Review Focus 5).
  - o teste existente "replace com projeto quebrado" continua passando e não cria passo.
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3: Implementar** (cópias com `structuredClone`; o `fileHandle` é guardado por referência, sem clonar).
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5: Commit** `feat: histórico de desfazer e refazer na loja`

---

### Task 2: Diagrama novo vazio e erros só ao executar

**Files:**
- Modify: `src/model/project.js`, `src/engine/validator.js`
- Test: `tests/project.test.js`, `tests/validator.test.js`

**Interfaces:**
- Produces: `createTab(p, name?)` e `createProject()` criam aba **sem nós**. `RUN_ONLY_CODES = ['NO_START', 'NO_END']` e `boardIssues(issues): Issue[]` (remove os de `RUN_ONLY_CODES`) em `validator.js`.
- [ ] **Step 1: Testes que falham:** `createProject()` → `tabs[0].nodes` deep-equal `[]`; `addTab` idem; `duplicateTab` continua copiando os nós; `boardIssues(validate(createDiagram()))` → `[]`, enquanto `validate` ainda contém `NO_START` e `NO_END`; `boardIssues` mantém `MULTIPLE_END`.
- [ ] **Step 2:** `npm test` → FAIL. **Step 3: Implementar.** **Step 4:** `npm test` → PASS.
- [ ] **Step 5: Commit** `feat: diagrama novo começa vazio; falta de entrada/saída só aparece ao executar`

---

### Task 3: Rotas com lados escolhidos, trecho do meio e lados sem conflito

**Files:**
- Modify: `src/ui/geometry.js`
- Test: `tests/geometry.test.js`

**Interfaces:**
- Produces:
  - `routeEdge(from, to, opts?: { exitSide?, entrySide?, mid? })` — `mid` substitui `midY` (formas com trecho do meio horizontal: saída e chegada verticais em lados opostos) ou `midX` (saída e chegada laterais opostas) ou o `y0`/`x0` do contorno em "U"/"C"; é limitado ao intervalo entre as pontas nas formas Z (nos contornos U/C, limitado a ficar fora dos dois elementos); ignorado em retas e "L".
  - `computeRoutes(d)` usa `edge.fromSide`/`edge.toSide`/`edge.mid` quando existem. Para linhas automáticas, além da regra das duas saídas do losango: um lado já usado como **saída** de um elemento não é escolhido como **chegada** nele, e vice-versa; tenta o próximo lado livre na ordem do mais próximo do outro elemento; sem lado livre, usa o padrão. Várias chegadas no mesmo lado são permitidas.
  - Rota inclui `middle: { index: number, axis: 'x'|'y' } | null` — índice do primeiro ponto do trecho do meio e o eixo em que ele pode ser arrastado (`'x'` = trecho vertical que anda para os lados).
  - `nearestSide(node, point): 'top'|'right'|'bottom'|'left'` — lado cujo ponto de ligação está mais perto.
- [ ] **Step 1: Testes que falham:**
  - `fromSide: 'right'`, `toSide: 'top'` respeitados em `computeRoutes`.
  - Z vertical (0,0)→(200,300) com `mid: 100` → pontos `(0,28),(0,100),(200,100),(200,272)`; `mid: 999` → limitado a `272`; `middle` = `{ index: 1, axis: 'y' }`.
  - contorno de volta com `mid: -300` → `x0 = -300`; `mid: 0` (dentro dos elementos) → limitado a `-120`.
  - rota reta com `mid` → `mid` ignorado, `middle: null`.
  - o caso relatado (imagem 6): ação A em (360,180) com saída automática para o losango em (360,340) e linha de outra ação B em (120,240) chegando em A → a chegada em A não usa o lado por onde A sai, e vice-versa.
  - laço com duas linhas chegando ao mesmo lado do losango continua válido (chegadas compartilhadas permitidas).
  - `nearestSide(action(0,0), {x: 90, y: 5}) === 'right'`, `{x: 0, y: -40}` → `'top'`.
  - a varredura de posições da v2 continua ortogonal, agora também com `mid` aleatório e lados forçados.
- [ ] **Step 2:** FAIL. **Step 3: Implementar.** **Step 4:** PASS.
- [ ] **Step 5: Commit** `feat: rotas respeitam lados escolhidos e trecho do meio ajustável`

---

### Task 4: SVG com estilos gravados nas formas

**Files:**
- Modify: `src/ui/canvas.js`

**Interfaces:**
- `renderTabSvg(tab, settings)` (sem parâmetro `theme`; remover o código morto do tema `paper` e `toSvgString`) monta o SVG no DOM fora da tela, lê `getComputedStyle` de cada forma e grava como atributos: `fill`, `stroke`, `stroke-width`, `stroke-dasharray`, `opacity` e, em textos, `font-family`, `font-size`, `font-weight`, `font-style`; remove `class` e não inclui `<style>`. Seta do `marker` também com `fill` gravado.
- [ ] **Step 1: Implementar.**
- [ ] **Step 2:** `npm test`, `npm run build`.
- [ ] **Step 3: Verificar:** exportar SVG de uma aba no navegador; o arquivo não contém `var(` nem `<style`; `convert arquivo.svg saida.png` (ImageMagick, que não entende variáveis de CSS, como visualizadores de imagem) gera imagem com o fundo da lousa e texto legível (conferir lendo o PNG).
- [ ] **Step 4: Commit** `fix: SVG exportado fiel à tela em qualquer visualizador`

---

### Task 5: Linhas editáveis no quadro

**Files:**
- Modify: `src/ui/canvas.js`, `src/ui/connect.js`, `src/ui/inspector.js`, `src/ui/styles.css`

**Interfaces:**
- Consumes: Task 1 (`group`, `endGroup`), Task 3 (`nodePort`, `nearestSide`, `middle`).
- Comportamento:
  - Alças nos 4 lados (`data-handle`, `data-side`). Puxar de uma alça cria a linha com `fromSide` = lado puxado e `toSide = nearestSide(destino, ponto solto)`. Linha criada pelo clique-clique também guarda os lados.
  - Linha selecionada: marcadores nas duas pontas (`.edge-end`, `data-end="from|to"`); arrastar e soltar perto de outro lado do mesmo elemento muda `fromSide`/`toSide` (um passo de histórico).
  - Linha selecionada com `middle`: alça no meio do trecho (`.edge-mid`); arrastar muda `mid` no eixo de `middle.axis`, fixa `fromSide`/`toSide` atuais (spec 2.9) e é um passo só (`group: 'mid:<id>'` + `endGroup()` ao soltar).
  - Mover elemento: `group: 'move:<id>'` + `endGroup()` ao soltar.
  - Inspector da linha: botão "Voltar ao automático" (remove `fromSide`, `toSide`, `mid`).
  - Ligação em andamento é cancelada em `'history'` (além de `'tab'`/`'replace'`).
- [ ] **Step 1: Implementar.**
- [ ] **Step 2:** `npm test`, `npm run build`.
- [ ] **Step 3: Verificar no navegador:** alças nos 4 lados; puxar da alça de baixo cria linha saindo por baixo; soltar perto do lado esquerdo do destino chega pela esquerda; trocar o lado de chegada arrastando o marcador; arrastar o trecho do meio de uma linha em Z; Ctrl+Z desfaz o arraste inteiro de uma vez; "Voltar ao automático" restaura; Ctrl+Z com ligação em andamento a cancela.
- [ ] **Step 4: Commit** `feat: escolher lados das linhas e arrastar o trecho do meio`

---

### Task 6: Execução — pergunta no centro, valores recolhíveis, bloqueio com o que falta

**Files:**
- Modify: `src/ui/runner.js`, `src/ui/scenarios-panel.js`, `src/ui/styles.css`

**Interfaces:**
- Consumes: Task 2 (`RUN_ONLY_CODES`, `boardIssues`).
- Comportamento:
  - Pergunta: `<dialog class="ask-dialog">` com título "Valor de `nome`", campo grande, botão OK; recusa vírgula dentro da janela; Esc/fechar interrompe a execução (mesmo efeito de Parar).
  - Seção "Valores de entrada" com `<details open>`/`<summary>` (seta nativa), guardando aberta/fechada durante a sessão.
  - Executar bloqueado: se há erros de `RUN_ONLY_CODES`, a mensagem lista as frases deles (ex.: "Falta o círculo verde de entrada."); senão "Corrija os erros marcados no diagrama antes de executar.". Cenários bloqueados mostram a mesma frase.
- [ ] **Step 1: Implementar.**
- [ ] **Step 2:** `npm test`, `npm run build`.
- [ ] **Step 3: Verificar no navegador:** projeto novo vazio não mostra mensagem de erro no quadro; Executar mostra "Falta o círculo verde de entrada"; modo sem formulário abre a janela no centro; vírgula recusada na janela; Esc interrompe; seção recolhe e abre.
- [ ] **Step 4: Commit** `feat: pergunta no centro da tela e valores de entrada recolhíveis`

---

### Task 7: Painéis e confirmações

**Files:**
- Modify: `src/ui/app.js`, `src/ui/inspector.js`, `src/ui/scenarios-panel.js`, `src/ui/tabs-bar.js`, `src/ui/canvas.js`, `src/ui/export.js`, `src/ui/template.html`, `src/ui/styles.css`

**Interfaces:**
- Consumes: Task 1 (undo/redo), Task 2 (`boardIssues`).
- Comportamento:
  - Barra superior: botões "Desfazer" e "Refazer" (desabilitados conforme `canUndo`/`canRedo`) e atalhos (Global Constraints). Edições de texto no inspector usam `group: 'campo:<id>:<prop>'`; toggles e operações de aba/cenário usam passo próprio.
  - Mensagem do quadro usa `boardIssues`: nada quando vazia; com erros, caixa maior (texto 16 px, título "N erros no diagrama" + "Clique nos elementos marcados para ver o que corrigir."); só avisos, mesma caixa em laranja.
  - Painel sem seleção: só "Nenhum elemento selecionado" e "Lembretes".
  - Confirmação (padrão das Global Constraints) em: Excluir cenário, Excluir elemento, Excluir linha.
  - Backspace não apaga mais; Delete continua.
  - Abas: todas com contorno; a ativa continua destacada.
  - Exportar: caixa "Selecionar todas" com estado parcial (`indeterminate`).
- [ ] **Step 1: Implementar.**
- [ ] **Step 2:** `npm test`, `npm run build`.
- [ ] **Step 3: Verificar no navegador:** desfazer/refazer por botão e atalho (criar elemento, digitar texto = 1 passo, excluir cenário, renomear aba, Novo projeto); diagrama certo sem mensagem; diagrama com erro mostra caixa maior; excluir cenário/elemento/linha pede segundo clique; Backspace não apaga; abas com contorno; "Selecionar todas" marca/desmarca e fica parcial.
- [ ] **Step 4: Commit** `feat: desfazer na interface, confirmações e ajustes visuais`

---

### Task 8: Salvar no mesmo arquivo

**Files:**
- Modify: `src/ui/export.js`

**Interfaces:**
- Consumes: Task 1 (`fileHandle`, `setFileHandle`, `replace(next, { fileHandle })`).
- Comportamento (spec 2.5):
  - Abrir projeto: com `window.showOpenFilePicker`, usa a janela do navegador (`types: [{ description: 'Projeto', accept: { 'text/html': ['.html'] } }]`), lê o arquivo e chama `store.replace(projeto, { fileHandle })`; sem o recurso, usa o `<input type="file">` atual e `fileHandle: null`.
  - Salvar projeto: com `store.fileHandle`, grava nele (`createWritable`, `write`, `close`) e avisa "Salvo em `nome`"; sem arquivo e com `window.showSaveFilePicker`, abre "Salvar como" (`suggestedName: 'projeto.html'`), grava e chama `setFileHandle`; sem o recurso, baixa `projeto.html` com o aviso da spec.
  - Novo projeto: `store.replace(novo, { fileHandle: null })`. Trazer abas não muda o arquivo.
  - Cancelamento (`AbortError`) não faz nada. Falta de permissão de gravação pede permissão (`requestPermission({ mode: 'readwrite' })`); negada → avisa "Sem permissão para gravar no arquivo; use Salvar de novo para escolher outro" e esquece o arquivo.
- [ ] **Step 1: Implementar.**
- [ ] **Step 2:** `npm test`, `npm run build`.
- [ ] **Step 3: Verificar no navegador** com `showOpenFilePicker`/`showSaveFilePicker` substituídos por versões falsas que registram o que foi gravado: abrir → salvar grava no mesmo arquivo; projeto novo → primeiro salvar pede local, segundo grava direto; Ctrl+Z depois de abrir B → salvar grava no arquivo anterior (Review Focus 1); cancelar a janela (falsa lança `AbortError`) não mostra aviso (Review Focus 4); sem as funções, salvar baixa `projeto.html` com o aviso.
- [ ] **Step 4: Commit** `feat: salvar grava no mesmo arquivo aberto`

---

### Task 9: Documentação

**Files:**
- Modify: `README.md`, `docs/pendencias.md`

- [ ] **Step 1:** README: desfazer/refazer e atalhos; diagrama novo vazio e "falta entrada/saída" ao executar; alças nos 4 lados, trocar lados, trecho do meio e "Voltar ao automático"; salvar no mesmo arquivo (Chrome/Edge) e o comportamento no Firefox; campos `fromSide`/`toSide`/`mid` no formato. Pendências: remover os itens resolvidos (Backspace, entrada e saída pelo mesmo lado, código morto do PDF) e acrescentar o que ficar para depois.
- [ ] **Step 2:** `npm test` e `npm run build` verdes.
- [ ] **Step 3: Commit** `docs: README e pendências da versão 3`
