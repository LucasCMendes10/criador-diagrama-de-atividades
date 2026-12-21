# Versão 2 (abas, linhas em ângulo reto, saída única) — Plano de Implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Evoluir o editor para projetos com várias abas, verbos no infinitivo, saída única, linhas em ângulo reto com setas ligadas, laço infinito por voltas e o novo fluxo de salvar/exportar/abrir.

**Architecture:** O núcleo continua puro e testado em Node (`src/lang`, `src/model`, `src/engine`, mais `src/ui/geometry.js` e as funções puras de `src/ui/export.js`). Entra um modelo de projeto (`src/model/project.js`) que contém as abas; cada aba tem o mesmo formato de diagrama da v1 (nós, linhas, cenários). A UI passa a trabalhar sobre o projeto, com a aba ativa como "diagrama atual".

**Tech Stack:** JavaScript puro + SVG, Node 22 (`node --test`), build por concatenação (`build.mjs`). Sem dependências.

**Spec:** `docs/superpowers/specs/2026-12-21-v2-abas-e-ajustes-design.md` (sobre a base `docs/superpowers/specs/2026-12-18-diagrama-de-atividades-design.md`)

## Global Constraints

- Mesmas regras de build da v1: `import { … } from '…';` em uma linha, `export` só na declaração, nomes de nível superior únicos entre todos os arquivos de `src/` (o arquivo novo de abas usa classes CSS `sheet-tab*`, porque `.tab` já existe no painel lateral).
- Verbos: `receber`, `calcular`, `exibir`. Os antigos (`recebe`, `calcula`, `exibe`) são recusados. Sem conversão da v1.
- Formato do projeto: `version: 2`, `{ version, id, settings: { showArrows: true, useForm: true }, activeTabId, tabs: [{ id, name, nodes, edges, scenarios }] }`. Cenário: `{ id, name, inputs, expectedOutputs, hideExpected }`. Nó `end` sem `name`. Arquivos `version: 1` são recusados.
- Laço: mais de **100** voltas num mesmo laço → `LOOP_LIMIT`; trava de segurança de **10000** elementos visitados → `STEP_LIMIT`. Ambos com mensagem começando por "Possível loop infinito". `settings.stepLimit` deixa de existir.
- Velocidade padrão no meio da barra: barra `min=200 max=2000`, valor inicial `1100` (duração por linha = `2200 - valor` ms).
- Setas ligadas por padrão (`showArrows: true`).
- Exportação: só HTML, SVG e PNG; SVG/PNG um arquivo por aba, só o desenho. Salvar = HTML com todas as abas, arquivo `projeto.html`.
- Mensagens e interface em português do Brasil.
- Execução direta na `main`, commits atômicos (pedido do usuário).

## Review Focus

1. **Nome de aba com caracteres proibidos em arquivo** (`Ex 1/2: média?`) → o download usa um nome válido (`Ex 1-2- média-`), não falha. Teste na Task 8 (`safeFileName`).
2. **Abrir um arquivo que não é projeto** (HTML qualquer, HTML da v1, JSON) → aviso "Este arquivo não é um projeto desta ferramenta" e o projeto atual intacto. Teste na Task 8 (`readProjectFromHtml`).
3. **Excluir a aba ativa / a última aba** → a ativa passa para a vizinha; a última não sai. Teste na Task 4.
4. **Posições quaisquer dos elementos** (inclusive destino exatamente acima, sobreposto ou na diagonal) → toda rota tem só trechos horizontais/verticais e números finitos. Teste na Task 5 (varredura de posições).
5. **Trazer as abas do mesmo arquivo duas vezes** → nomes e ids únicos, cenários copiados sem compartilhar objetos. Teste na Task 4.

---

## Estrutura de arquivos

```
src/model/project.js       (novo)  projeto, abas, (de)serialização v2, mesclar, subconjunto
src/model/diagram.js       (mod)   sem settings/serialize/deserialize; createDiagram vira conteúdo de aba
src/engine/loops.js        (novo)  dominadores, linhas de volta, corpo dos laços
src/engine/interpreter.js  (mod)   verbos novos, contagem de voltas, trava, fim sem nome
src/engine/validator.js    (mod)   MULTIPLE_END, verbos novos
src/engine/analysis.js     (mod)   verbos novos
src/engine/scenarios.js    (mod)   sem expectedEnd, LOOP_LIMIT → 'loop'
src/lang/parser.js         (mod)   verbos novos
src/ui/geometry.js         (mod)   portas, rotas em ângulo reto, ponto ao longo da rota
src/ui/store.js            (mod)   loja do projeto (aba ativa, operações de aba)
src/ui/canvas.js           (mod)   desenha rotas, setas, vista por aba, SVG avulso por aba
src/ui/runner.js           (mod)   bolinha pela rota, formulário por aba, velocidade no meio
src/ui/inspector.js        (mod)   verbos novos, saída sem nome
src/ui/scenarios-panel.js  (mod)   sem "deve terminar em", resultados por aba
src/ui/tabs-bar.js         (novo)  barra de abas
src/ui/export.js           (mod)   salvar, exportar (janela), abrir, trazer abas, autosave do projeto
src/ui/app.js              (mod)   montagem
src/ui/template.html, src/ui/styles.css (mod)
build.mjs                  (mod)   ordem: + model/project.js após model/diagram.js, engine/loops.js antes de interpreter, ui/tabs-bar.js após scenarios-panel
tests/…                    (mod/novos)
```

---

### Task 1: Verbos no infinitivo

**Files:**
- Modify: `src/lang/parser.js`, `src/engine/analysis.js`, `src/engine/interpreter.js`, `src/engine/validator.js`, `src/ui/inspector.js`, `src/ui/canvas.js`, `src/ui/runner.js`, `src/ui/connect.js` (só se citar verbos)
- Test: `tests/parser.test.js`, `tests/helpers.js`, demais testes que usam verbos

**Interfaces:**
- Produces: `parseAction(verb: 'receber'|'calcular'|'exibir', text)` → `{verb:'receber', variable} | {verb:'calcular', variable, expr} | {verb:'exibir', expr}`. Nós de ação usam `verb: 'receber'|'calcular'|'exibir'`.

- [ ] **Step 1: Testes que falham** em `tests/parser.test.js`: trocar os verbos dos testes existentes para os novos e acrescentar `parseAction('recebe','x')`, `('calcula','x = 1')`, `('exibe','"a"')` lançam `PARSE` com mensagem contendo `Ação desconhecida`; mensagem de `calcular` sem atribuição continua contendo `resultado não guardado`; mensagem de verbo vazio contém `receber, calcular ou exibir`. Em `tests/helpers.js`, renomear os construtores para `receber`, `calcular`, `exibir` (gerando `verb: 'receber'` etc.) e atualizar os usos em todos os testes.
- [ ] **Step 2:** `npm test` → FAIL (parser ainda usa os verbos antigos).
- [ ] **Step 3: Implementar** a troca em todos os arquivos listados (switch do parser, `nodeDefs`/`nodeUses`/`recebeVariables` → renomear para `receberVariables`, interpretador, `DUPLICATE_RECEBE` → `DUPLICATE_RECEBER` com mensagem "A variável X já é recebida em outro retângulo", `VERB_HELP`/opções do `<select>` do inspector, rótulo do retângulo no canvas, textos do runner e do guia da linguagem). Atualizar o nome `recebeVariables` em todos os consumidores (`runner.js`, `scenarios-panel.js`).
- [ ] **Step 4:** `npm test` → PASS; `npm run build` sem erro; `grep -rn "recebe\b\|'calcula'\|'exibe'" src` sem resultados.
- [ ] **Step 5: Commit** `feat: verbos no infinitivo (receber, calcular, exibir)`

---

### Task 2: Saída única

**Files:**
- Modify: `src/engine/validator.js`, `src/engine/interpreter.js`, `src/engine/scenarios.js`, `src/ui/inspector.js`, `src/ui/app.js`, `src/ui/scenarios-panel.js`, `src/ui/canvas.js`
- Test: `tests/validator.test.js`, `tests/interpreter.test.js`, `tests/scenarios.test.js`, `tests/helpers.js`

**Interfaces:**
- Produces: issue `MULTIPLE_END` (error, um por círculo vermelho quando há mais de um, mensagem "Só pode existir um círculo de saída; ligue todos os caminhos a ele"). Evento final do interpretador: `{type:'end', nodeId, viaEdgeId}` (sem `name`). `runScenario` → `{status, outputs, error?, mismatches}` (sem `endName`; ignora `expectedEnd` se vier).

- [ ] **Step 1: Testes que falham:**
  - `tests/helpers.js`: `idadeDiagram()` passa a ter **um** `end` (`fim`) com as duas ações ligadas a ele; ids das linhas continuam sequenciais (ajustar expectativas de `viaEdgeId` nos testes).
  - validator: diagrama com dois `end` → `codes` inclui `MULTIPLE_END@f1` e `MULTIPLE_END@f2`; `idadeDiagram()` → `[]`.
  - interpreter: evento final `deepEqual` `{ type: 'end', nodeId: 'fim', viaEdgeId: <id> }`.
  - scenarios: remover testes de `expectedEnd`; cenário com `expectedEnd: 'X'` (legado) é ignorado e passa; resultado não tem `endName`.
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3: Implementar.** Inspector do `end`: só texto "Saída: todos os caminhos terminam aqui." (sem campo de nome). Canvas: não desenha nome do círculo. Paleta (`app.js`): botão "Saída" com um `end` já existente na aba → `showToast('Só pode existir um círculo de saída; ligue todos os caminhos a ele')` e não cria. Formulário de cenário: remover o campo "Deve terminar em" e a exibição "termina em".
- [ ] **Step 4:** `npm test` → PASS; build ok.
- [ ] **Step 5: Commit** `feat: diagrama com uma única saída`

---

### Task 3: Laço infinito por voltas

**Files:**
- Create: `src/engine/loops.js`
- Modify: `src/engine/interpreter.js`, `src/engine/scenarios.js`, `build.mjs` (ordem)
- Test: `tests/loops.test.js`, `tests/interpreter.test.js`, `tests/scenarios.test.js`

**Interfaces:**
- Produces: `analyzeLoops(d): { backEdges: Map<edgeId, headerId>, loopBody: Map<headerId, Set<nodeId>> }`; `createRun(d, { inputs?, loopLimit = 100, stepLimit = 10000 })`. Erros `LOOP_LIMIT` (nodeId = início do laço; mensagem "Possível loop infinito: este laço passou de 100 voltas") e `STEP_LIMIT` (mensagem "Possível loop infinito: a bolinha passou por 10000 elementos sem chegar ao fim"). Constantes exportadas `DEFAULT_LOOP_LIMIT = 100`, `DEFAULT_STEP_LIMIT = 10000`.
- `runScenario`: `LOOP_LIMIT` e `STEP_LIMIT` → `status: 'loop'`.

- [ ] **Step 1: Testes que falham** (`tests/loops.test.js`, `tests/interpreter.test.js`; helper novo `whileDiagram(limit)` = `c = 0` → losango `c < limit` (true → `c = c + 1` → volta ao losango; false → fim) e `tabuadaDiagram(outer, inner)` com laço dentro de laço):
  - `analyzeLoops(contadorDiagram())`: exatamente uma linha de volta (a que chega no losango), cabeça = losango, corpo contém losango, incremento e exibir.
  - `analyzeLoops(idadeDiagram())`: nenhuma linha de volta.
  - `whileDiagram(100)` termina com `end` (100 voltas); `whileDiagram(101)` → `LOOP_LIMIT` no losango.
  - `tabuadaDiagram(11, 10)` termina com `end` (contagem do laço de dentro zera a cada volta do de fora).
  - laço sem incremento → `LOOP_LIMIT` (não mais `STEP_LIMIT`).
  - `createRun(whileDiagram(50), { stepLimit: 40 })` → `STEP_LIMIT`.
  - `runScenario` em laço sem incremento → `status: 'loop'`, `error.code === 'LOOP_LIMIT'`.
  - remover testes que usavam `settings.stepLimit`.
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3: Implementar.** `analyzeLoops`: nós alcançáveis a partir do `start`; dominadores pelo método iterativo (`dom(start) = {start}`, `dom(n) = {n} ∪ ⋂ dom(pred)`); linha `u→h` é de volta se `h ∈ dom(u)`; corpo do laço de `h` = `h` mais todos os nós que chegam em `u` andando para trás sem passar por `h` (união para várias linhas de volta da mesma cabeça). Interpretador: ao percorrer a linha `e` para o nó `t`: se `t` é cabeça e `e.from ∉ loopBody(t)` → zera contadores das linhas de volta de `t`; se `e` é linha de volta → incrementa; passando de `loopLimit` → erro `LOOP_LIMIT` em `t`. Antes de visitar, se `steps >= stepLimit` → `STEP_LIMIT`.
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5: Commit** `feat: loop infinito a partir da volta 101, com trava de segurança`

---

### Task 4: Modelo de projeto com abas

**Files:**
- Create: `src/model/project.js`
- Modify: `src/model/diagram.js`, `build.mjs` (ordem)
- Test: `tests/project.test.js`, `tests/diagram.test.js`

**Interfaces:**
- `diagram.js`: remove `serialize`, `deserialize`, `DIAGRAM_VERSION` e `settings`; `createDiagram()` → `{ nodes: [], edges: [], scenarios: [] }`; mantém as funções de nós, linhas e cenários (`addScenario` sem `expectedEnd`).
- `project.js` produz:
  - `PROJECT_VERSION = 2`
  - `createProject(): Project` — uma aba "Diagrama 1" com `start` em (360, 96) e `end` em (360, 456); `settings = { showArrows: true, useForm: true }`
  - `createTab(project, name?): Tab` (não insere; id `t<N>` único; nome padrão "Diagrama N" com o menor N não usado)
  - `getActiveTab(p): Tab`, `setActiveTab(p, id): void`
  - `addTab(p): Tab` (insere no fim, ativa)
  - `renameTab(p, id, name): void` (trim; vazio é ignorado)
  - `duplicateTab(p, id): Tab` (cópia profunda com cenários, nome "`<nome>` (cópia)", inserida logo após, ativa)
  - `removeTab(p, id): boolean` (false se for a última; se era a ativa, ativa a vizinha à direita, ou à esquerda se era a última da lista)
  - `mergeTabs(p, other: Project): number` (copia profunda de todas as abas de `other`, ids novos, nome repetido ganha " (2)", " (3)"…; não muda a aba ativa; retorna quantas)
  - `subsetProject(p, tabIds: string[]): Project` (id de projeto novo, só as abas pedidas na ordem do projeto, ativa = primeira)
  - `serializeProject(p): string`; `deserializeProject(json): Project` (lança `Error('Este arquivo não é um projeto desta ferramenta')` se não for JSON, se `version !== 2` ou se não houver `tabs` não vazio; normaliza nós/cenários como a `normalizeNode`/`normalizeScenario` da v1, descarta `expectedEnd` e `name` de `end`; `activeTabId` inválido → primeira aba)
- [ ] **Step 1: Testes que falham:** um teste por função acima, incluindo os casos do Review Focus 3 e 5: remover a aba ativa do meio ativa a da direita; remover a última aba da lista ativa a da esquerda; remover a única aba retorna `false`; `mergeTabs` duas vezes do mesmo projeto → nomes `Diagrama 1`, `Diagrama 1 (2)`, `Diagrama 1 (3)`, ids distintos, e alterar um cenário copiado não altera o original; `deserializeProject('{"version":1,"nodes":[]}')` lança com a mensagem exata; ida e volta `deserializeProject(serializeProject(p))` deep-equal `p`. Em `tests/diagram.test.js`, remover os testes de `serialize/deserialize/settings` e ajustar `createDiagram`.
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3: Implementar** (`structuredClone` para cópias profundas; ids de nós/linhas/cenários dentro da aba copiada podem continuar iguais, só o id da aba muda).
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5: Commit** `feat: modelo de projeto com várias abas`

---

### Task 5: Rotas em ângulo reto

**Files:**
- Modify: `src/ui/geometry.js`
- Test: `tests/geometry.test.js`

**Interfaces:**
- Produces:
  - `nodePort(node, side: 'top'|'right'|'bottom'|'left'): {x, y}` — retângulo: meio do lado; losango: vértice; círculo: ponto cardeal (r 18).
  - `routeEdge(from, to, opts?: { exitSide?, entrySide? }): { points: {x,y}[], exitSide, entrySide }`
  - `computeRoutes(d): Map<edgeId, { points, exitSide, entrySide, labelAt: {x,y} }>`
  - `pointAlong(points, t: 0..1): {x, y}` (por comprimento)
  - `edgeEndpoints` da v1 deixa de ser usado pelo canvas (pode ser removido com seus testes).
- Regras (spec 2.3):
  - Lados padrão: `|dy| >= |dx|` e `dy > 0` → sai `bottom`, entra `top`; `|dy| < |dx|` → sai `right`/`left` conforme `dx`, entra pelo lado oposto; `|dy| >= |dx|` e `dy < 0` → **linha de volta**: sai `left`, entra `left`.
  - Formas: mesmos eixos alinhados → 2 pontos (reta); vertical→vertical ou horizontal→horizontal desalinhados → "Z" com dobra no meio (`midY` ou `midX`); horizontal→vertical (`top`) → "L" com canto `(end.x, start.y)`; vertical→horizontal → "L" com canto `(start.x, end.y)`; linha de volta → "U": `x0 = min(esq. da origem, esq. do destino) - 40` (ou `max(dir.) + 40` se pelo lado direito), pontos `start, (x0, start.y), (x0, end.y), end`.
  - `computeRoutes`: primeiro as linhas normais, depois as de volta. Losango com duas saídas no mesmo lado → a segunda (ordem das linhas) sai pela ponta lateral voltada ao destino (`right` se `to.x >= from.x`, senão `left`) e entra pelo `top` do destino (forma "L"). Linha de volta cujo `left` do destino já é usado por outra rota (como saída ou chegada) → usa `right` nos dois lados.
  - `labelAt`: ponto no primeiro trecho a `min(22, metade do trecho)` da saída.
- [ ] **Step 1: Testes que falham:**
  - `nodePort` dos quatro tipos (ex.: ação em (0,0): `right` = (80, 0), `bottom` = (0, 28); losango: `left` = (-70, 0); círculo: `top` = (0, -18)).
  - abaixo alinhado → `[(0,28),(0,272)]` para ações em (0,0) e (0,300).
  - abaixo desalinhado (0,0)→(200,300) → 4 pontos `(0,28),(0,150),(200,150),(200,272)`.
  - ao lado (0,0)→(300,40) → sai `right`, entra `left`, 4 pontos com `midX = 150`.
  - linha de volta (0,300)→(0,0) → sai e entra `left`, `x0 = -120`.
  - losango em (0,0) com `true` para (0,200) e `false` para (0,300) → as duas rotas têm `exitSide` diferentes.
  - contador (`tests/helpers.js` com posições: losango (0,100), incremento (0,220), exibir (0,320), fim (300,100) pela `false`) → a linha de volta entra pela `left` do losango; se a `false` usar a ponta `left`, a de volta usa `right`.
  - Review Focus 4: para origem em (0,0) e destino em cada ponto de uma grade de -300..300 passo 75 (incluindo (0,0)), toda rota tem coordenadas finitas e cada par de pontos consecutivos compartilha `x` ou `y`.
  - `pointAlong([(0,0),(0,100),(100,100)], 0.75)` → `(50,100)`; `t=0` → início; `t=1` → fim.
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3: Implementar.**
- [ ] **Step 4:** `npm test` → PASS.
- [ ] **Step 5: Commit** `feat: rotas das linhas em ângulo reto`

---

### Task 6: Loja do projeto, canvas com rotas e execução pela rota

**Files:**
- Modify: `src/ui/store.js`, `src/ui/canvas.js`, `src/ui/runner.js`, `src/ui/inspector.js`, `src/ui/connect.js`, `src/ui/scenarios-panel.js`, `src/ui/app.js`, `src/ui/styles.css`

**Interfaces:**
- Consumes: Task 4 (`project.js`), Task 5 (`computeRoutes`, `pointAlong`).
- Produces (store): `createStore(project)` com `store.project`, `get(): Tab` (aba ativa), `settings` (getter → `project.settings`), `update(fn: (tab) => void)` emite `'diagram'`, `updateProject(fn: (project) => void)` emite `'project'`, `setActiveTab(id)` emite `'tab'` (limpa seleção; ignorado com `mode === 'run'`), `replace(project)` emite `'replace'`, `issues` sempre da aba ativa. Consumidores tratam `'tab'` como `'replace'` (redesenhar tudo).
- Produces (canvas): desenha cada linha como `<polyline>` com os pontos de `computeRoutes`, linha de clique larga igual, rótulo em `labelAt`, `marker-end` quando `store.settings.showArrows`; `routeOf(edgeId): {x,y}[]`; vista (pan/zoom) guardada por id de aba; `renderTabSvg(tab, settings, { theme }): { svg, width, height }` monta o SVG avulso a partir dos dados (sem clonar o quadro), usado pelo PNG/SVG de qualquer aba.
- Runner: bolinha percorre `routeOf(viaEdgeId)` com `pointAlong`; valores do formulário guardados por aba; barra de velocidade com valor inicial `1100`.
- Scenarios panel: resultados e "revelados" guardados por aba; redesenha em `'tab'`.
- Inspector/connect/app: usar `store.settings` no lugar de `d.settings`; checkbox "Mostrar setas" lê e grava `project.settings.showArrows` (padrão ligado).
- [ ] **Step 1: Implementar** os itens acima.
- [ ] **Step 2:** `npm test` (núcleo continua verde) e `npm run build`.
- [ ] **Step 3: Verificar no navegador** (Playwright, `file://…/dist/diagrama-de-atividades.html`): diagrama novo mostra setas ligadas; montar maior/menor de idade e o contador; linhas só com trechos retos (inspecionar `points` das `polyline`); linha de volta do contador sai e entra pela esquerda; executar: a bolinha segue as dobras, barra de velocidade começa no meio; contador termina com 11 saídas; sem erros no console.
- [ ] **Step 4: Commit** `feat: interface sobre o projeto, com linhas em ângulo reto e setas ligadas`

---

### Task 7: Barra de abas

**Files:**
- Create: `src/ui/tabs-bar.js`
- Modify: `src/ui/template.html`, `src/ui/styles.css`, `src/ui/app.js`, `build.mjs`

**Interfaces:**
- Consumes: store (Task 6), `addTab`, `renameTab`, `duplicateTab`, `removeTab`, `setActiveTab` (Task 4).
- Produces: `createTabsBar(el: HTMLElement, store): void`.
- Comportamento: barra `nav.sheet-tabs` embaixo do quadro, uma `button.sheet-tab` por aba (ativa destacada, `aria-selected`), botão "+" (Nova aba). Duplo clique no nome → campo de texto no lugar; Enter/blur salva, Esc cancela. Botão "⋯" da aba ativa abre menu com Renomear, Duplicar, Excluir; Excluir troca o texto para "Clique de novo para excluir" por 3 s; com uma aba só, Excluir fica desabilitado. Tudo desabilitado com `store.mode === 'run'`.
- [ ] **Step 1: Implementar.**
- [ ] **Step 2:** `npm run build`; `npm test`.
- [ ] **Step 3: Verificar no navegador:** criar 3 abas; cada uma com seu diagrama e um cenário próprio; trocar de aba mantém cada diagrama, vista e cenários; renomear por duplo clique; duplicar copia diagrama e cenários; excluir pede o segundo clique; a única aba não pode ser excluída; durante execução as abas não trocam; recarregar a página (autosave) traz todas as abas.
- [ ] **Step 4: Commit** `feat: barra de abas de diagramas`

---

### Task 8: Salvar, exportar, abrir e trazer abas

**Files:**
- Modify: `src/ui/export.js`, `src/ui/app.js`, `src/ui/template.html`, `src/ui/styles.css`
- Test: `tests/export.test.js`

**Interfaces:**
- Funções puras (testadas):
  - `embedProjectJson(templateHtml, json): string` (renomeia `embedDiagramJson`; mesma regra de `<` → `\u003c`)
  - `readProjectFromHtml(html: string): Project` — extrai o conteúdo de `<script id="diagram-data" type="application/json">` e chama `deserializeProject`; sem o bloco, `null` ou versão diferente → lança `Error('Este arquivo não é um projeto desta ferramenta')`
  - `safeFileName(name: string, ext: string): string` — troca `/ \ : * ? " < > |` por `-`, apara espaços, vazio vira `diagrama`, acrescenta `.ext`
  - `textHash(text)`, `pickInitialProject(embedded, embeddedHash, entries)` (mesma regra da v1, agora com projetos)
- DOM: `loadInitialProject(fallback)`, `installAutosave(store, base)` (salva `store.project`), `saveProject(store, template)` (baixa `projeto.html` com todas as abas), `openExportDialog(store, template, canvas)`, `openProjectFile(file, store)`, `bringTabsFile(file, store)`, `installFileActions(container, { store, canvas, template, newProject })`.
- Botões da barra superior: **Novo projeto** (segundo clique confirma), **Abrir projeto** (segundo clique confirma e abre o seletor `.html`), **Trazer abas**, **Salvar projeto** (primário), **Exportar**.
- Janela Exportar (`<dialog>`): lista de abas com caixas (a ativa marcada), formato HTML / SVG / PNG, botão Exportar desabilitado sem aba marcada. HTML → `subsetProject` embutido (nome `projeto.html`, ou `safeFileName(nome da aba, 'html')` se só uma); SVG/PNG → um download por aba com `safeFileName(nome, 'svg'|'png')`, desenho via `canvas.renderTabSvg(tab, settings, { theme: 'board' })`.
- Removidos: exportar PDF, exportar/importar JSON e o CSS de impressão/`paper`.
- [ ] **Step 1: Testes que falham** (`tests/export.test.js`): `embedProjectJson` (casos da v1 adaptados ao projeto); `readProjectFromHtml` de um HTML gerado por `embedProjectJson` devolve o projeto; de um HTML sem o bloco, com `null`, e com um projeto `version: 1` lança a mensagem exata; `safeFileName('Ex 1/2: média?', 'png') === 'Ex 1-2- média-.png'`, `safeFileName('   ', 'svg') === 'diagrama.svg'`; `pickInitialProject` com os mesmos casos do teste v1.
- [ ] **Step 2:** `npm test` → FAIL.
- [ ] **Step 3: Implementar.** Abrir: arquivo inválido → `showToast` com a mensagem e projeto atual intacto. Trazer abas: `mergeTabs` + toast "N abas trazidas".
- [ ] **Step 4:** `npm test` → PASS; build.
- [ ] **Step 5: Verificar no navegador:** salvar projeto com 2 abas → abrir o `projeto.html` baixado (localStorage limpo) → 2 abas, cenários, execução e edição funcionam; exportar só a aba 2 em HTML → arquivo abre com 1 aba; exportar 2 abas em PNG e SVG → 2 arquivos de cada, com o nome das abas; abrir projeto a partir do HTML salvo substitui o atual; trazer abas do mesmo arquivo duas vezes → nomes " (2)", " (3)"; abrir um HTML qualquer → aviso, nada muda.
- [ ] **Step 6: Commit** `feat: salvar, exportar por aba, abrir projeto e trazer abas`

---

### Task 9: Documentação

**Files:**
- Modify: `README.md`, `docs/pendencias.md`

- [ ] **Step 1:** README: verbos no infinitivo, saída única, linhas em ângulo reto e setas, abas, salvar/exportar/abrir/trazer abas, loop infinito (100 voltas por laço, trava de 10000), formato `version: 2` com exemplo completo (uma aba, cenário sem `expectedEnd`). Pendências: remover os itens resolvidos (limite de 500 passos; o item de nomes de saída deixa de existir) e acrescentar "desvio de obstáculos nas linhas" e "reordenar abas arrastando".
- [ ] **Step 2:** `npm test` e `npm run build` verdes.
- [ ] **Step 3: Commit** `docs: README e pendências da versão 2`
