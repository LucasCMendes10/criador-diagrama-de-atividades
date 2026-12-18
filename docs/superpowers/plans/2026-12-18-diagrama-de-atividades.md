# Criador de Diagrama de Atividades — Plano de Implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Um único arquivo .html, sem dependências, onde o aluno desenha um diagrama de atividades, escreve ações/condições numa mini-linguagem, roda o fluxo vendo uma bolinha branca percorrê-lo, cria cenários de teste e exporta (HTML editável, PNG, PDF, JSON).

**Architecture:** Núcleo puro em JS (linguagem, modelo do diagrama, validador, interpretador passo a passo, cenários) testado em Node com `node:test`. Camada de UI em SVG + DOM que só consome o núcleo. Um script `build.mjs` concatena os módulos de `src/` num único `dist/diagrama-de-atividades.html`.

**Tech Stack:** JavaScript ES2022 puro (módulos ES em `src/`), SVG, Node 22 (`node --test`) para testes e build. Zero dependências npm.

**Spec:** `docs/superpowers/specs/2026-12-18-diagrama-de-atividades-design.md`

## Global Constraints

- Nenhuma dependência de runtime nem de npm; o HTML gerado funciona aberto via `file://`, offline.
- Interface e mensagens de erro em português do Brasil, curtas e didáticas.
- Proibido `eval`/`new Function` para executar o que o aluno escreve.
- Módulos em `src/` usam só `import { a, b } from './x.js';` em **uma linha** e `export function|const|class` na declaração (sem `export default`, sem `export { }`), porque o build remove essas linhas/palavras e concatena tudo num IIFE. Nomes de nível superior devem ser **únicos entre todos os arquivos de `src/`**.
- Formato do diagrama: JSON com `version: 1` (estável para o plugin da fase 2).
- Limite padrão de passos: `500`. "Passo" = cada elemento visitado pela bolinha.
- Operadores de comparação: `=`, `==` (iguais), `!=`, `<`, `>`, `>=`, `<=`. Lógicos: `e`, `ou` (`e` antes de `ou`; curto-circuito). Aritméticos: `+ - * / %`, menos unário, parênteses, precedência do JS.
- Tipos: `number` e `text`. Entrada digitada: remove espaços nas pontas; `^-?\d+(\.\d+)?$` vira número (**só ponto**), senão texto (vazio é texto válido; `3,5` é texto).
- `formatValue` de número: no máximo 10 casas decimais, sem zeros à direita (`0.1+0.2` → `"0.3"`).
- Nomes de variável: `^[A-Za-z_][A-Za-z0-9_]*$` (**sem acento, não começa por número**), diferenciam maiúsculas; `e` e `ou` são reservadas.
- Comandos: testes `npm test`; build `npm run build`.

## Review Focus

1. **Texto do aluno com `</script>` ou `<` no HTML exportado** — o arquivo exportado deve abrir normalmente e preservar o texto. Teste em Task 11 (`embedDiagramJson`).
2. **Variáveis com acento (`média`, `situação`)** — alunos brasileiros vão digitar; devem ser recusadas com mensagem que explica "sem acento", não um erro genérico de sintaxe. Teste em Task 2.
3. **Vírgula decimal dentro de expressão (`nota * 0,5`)** — deve dar erro de análise com dica "use ponto". Teste em Task 2.
4. **Cenário salvo antes de o aluno renomear/adicionar um `recebe`** — variável faltante no cenário deve dar resultado `error` com `MISSING_INPUT` nomeando a variável, não travar. Teste em Task 7.
5. **Ponto flutuante em `exibe` (`0.1 + 0.2`, `10 / 3`)** — saída `0.3` e `3.3333333333`, para cenários baterem. Teste em Task 1.

---

## Estrutura de arquivos

```
package.json                 # "type":"module", scripts test/build
build.mjs                    # concatena src/ -> dist/diagrama-de-atividades.html
src/lang/errors.js           # LangError
src/lang/values.js           # inferInput, formatValue
src/lang/lexer.js            # tokenize
src/lang/parser.js           # parseExpression, parseCondition, parseAction, collectVariables
src/lang/evaluator.js        # evaluate, evaluateCondition
src/model/diagram.js         # estrutura, edição, conexões, (de)serialização
src/engine/analysis.js       # nodeDefs, nodeUses, recebeVariables
src/engine/validator.js      # validate, hasErrors
src/engine/interpreter.js    # createRun (máquina de passos)
src/engine/scenarios.js      # runScenario
src/ui/geometry.js           # edgeEndpoints, nodeSize
src/ui/store.js              # estado da UI + autosave
src/ui/canvas.js             # render SVG, mover/selecionar/remover nós
src/ui/connect.js            # conectar: clique-clique e arrastar
src/ui/inspector.js          # painel de edição do nó + issues
src/ui/runner.js             # execução animada, formulário, variáveis, saída
src/ui/scenarios-panel.js    # CRUD e execução de cenários
src/ui/export.js             # HTML, PNG, PDF, JSON
src/ui/app.js                # bootstrap
src/ui/template.html         # casca HTML (placeholders CSS/JS/dados)
src/ui/styles.css
tests/*.test.js              # um arquivo por módulo do núcleo + build
```

Ordem de concatenação no build (dependências antes): errors, values, lexer, parser, evaluator, diagram, analysis, validator, interpreter, scenarios, geometry, store, canvas, connect, inspector, runner, scenarios-panel, export, app.

## Tipos compartilhados (referência para todas as tasks)

```js
// Value
{ type: 'number', value: number } | { type: 'text', value: string }

// Expr
{kind:'num',value} | {kind:'text',value} | {kind:'var',name} | {kind:'neg',operand} | {kind:'bin',op,left,right}   // op: + - * / %
// Cond
{kind:'compare', op, left: Expr, right: Expr}   // op: '==' (para = e ==), '!=', '<', '>', '<=', '>='
| {kind:'and'|'or', left: Cond, right: Cond}
// Action
{verb:'recebe', variable} | {verb:'calcula', variable, expr} | {verb:'exibe', expr}

// Diagram
{ version: 1, id: string, nodes: Node[], edges: Edge[], scenarios: Scenario[],
  settings: { showArrows: false, useForm: true, stepLimit: 500 } }
// Node
{ id, type: 'start'|'end'|'action'|'decision', x, y,
  name?: string,                                  // end
  verb?: 'recebe'|'calcula'|'exibe', text?: string, // action ("media = (a+b)/2", "idade", "\"Olá\"")
  condition?: string }                            // decision
// Edge
{ id, from, to, label?: 'true'|'false' }          // label só quando from é decision
// Scenario
{ id, name, inputs: Record<string,string>, expectedOutputs: string[], expectedEnd: string, hideExpected: boolean }
// Issue
{ severity: 'error'|'warning', code, nodeId?: string, message: string }
```

---

### Task 1: Projeto, erros e valores

**Files:**
- Create: `package.json`, `.gitignore` (`dist/`, `node_modules/`), `src/lang/errors.js`, `src/lang/values.js`
- Test: `tests/values.test.js`

**Interfaces:**
- Produces: `class LangError extends Error { constructor(code: string, message: string, extra?: object) }` com `this.code`, e campos de `extra` copiados (`nodeId`, `variable`...). `inferInput(raw: string): Value`, `formatValue(v: Value): string`.

- [ ] **Step 1: `package.json`** com `"type": "module"`, `"scripts": { "test": "node --test tests/", "build": "node build.mjs" }`, sem dependências.
- [ ] **Step 2: Escrever testes que falham** (`tests/values.test.js`, `node:test` + `node:assert/strict`):
  - `inferInput('15')` → `{type:'number', value:15}`; `inferInput(' 3.5 ')` → number 3.5; `inferInput('3,5')` → text `'3,5'`; `inferInput('-2.25')` → number -2.25
  - `inferInput('Ana')` → text `'Ana'`; `inferInput('  ')` → text `''`; `inferInput('1e3')` → text `'1e3'`; `inferInput('12abc')` → text
  - `formatValue({type:'number',value:0.1+0.2})` → `'0.3'`; `10/3` → `'3.3333333333'`; `7` → `'7'`; `-0.5` → `'-0.5'`
  - `formatValue({type:'text',value:'Olá'})` → `'Olá'`
  - `new LangError('TYPE_MISMATCH','msg',{nodeId:'n1'})` tem `.code === 'TYPE_MISMATCH'`, `.nodeId === 'n1'`, `instanceof Error`
- [ ] **Step 3: Rodar** `npm test` → FAIL (módulos não existem).
- [ ] **Step 4: Implementar** `errors.js` e `values.js`. Formatação: `String(Number(n.toFixed(10)))`.
- [ ] **Step 5: Rodar** `npm test` → PASS.
- [ ] **Step 6: Commit** `feat: scaffold do projeto e valores da linguagem`

---

### Task 2: Lexer e parser

**Files:**
- Create: `src/lang/lexer.js`, `src/lang/parser.js`
- Test: `tests/parser.test.js`

**Interfaces:**
- Consumes: `LangError`.
- Produces: `tokenize(src: string): Token[]` (Token `{type:'num'|'text'|'ident'|'op'|'lparen'|'rparen'|'and'|'or'|'eof', value, pos}`); `parseExpression(src: string): Expr`; `parseCondition(src: string): Cond`; `parseAction(verb: string, text: string): Action`; `collectVariables(ast: Expr|Cond): Set<string>`; `isValidVariableName(name: string): boolean`.
- Todos os erros são `LangError('PARSE', mensagem)`.

- [ ] **Step 1: Testes que falham:**
  - `parseExpression('nota1 + nota2 / 2')` → `bin +` com `right` = `bin /` (precedência do JS)
  - `parseExpression('(nota1 + nota2) / 2')` → raiz `bin /`
  - `parseExpression('-x * 2')` → raiz `bin *` com `left` `{kind:'neg'}`
  - `parseExpression('"Olá, " + nome')` e `parseExpression("'oi'")` → literais de texto (aspas duplas ou simples)
  - `parseExpression('média + 1')` lança `PARSE` com mensagem contendo `sem acento`; `parseAction('recebe', 'situação')` idem; `parseAction('recebe', '1nota')` lança `PARSE` com mensagem contendo `não pode começar com número`; `parseAction('recebe', 'nota_1')` ok
  - `parseExpression('nota * 0,5')` lança `PARSE` cuja mensagem contém `use ponto`
  - `parseExpression('a < 3')` lança `PARSE` (comparação só em condição)
  - `parseExpression('a +')`, `parseExpression('(a')`, `parseExpression('"abc')` lançam `PARSE`
  - `parseCondition('idade = 18')` e `('idade == 18')` → `{kind:'compare', op:'=='}`
  - `parseCondition('idade < 18 e responsavel >= 1')` → raiz `and`
  - `parseCondition('a < 1 ou b > 2 e c = 3')` → raiz `or`, `right` é `and`
  - `parseCondition('(a < 1 ou b > 2) e c = 3')` → raiz `and`
  - `parseCondition('a + b > c')` → compare com `left` `bin +`
  - `parseCondition('ativo')` lança `PARSE` (precisa ser comparação); `parseCondition('a < b < c')` lança `PARSE`
  - `parseAction('recebe', ' idade ')` → `{verb:'recebe', variable:'idade'}`; `parseAction('recebe', 'e')` e `('recebe','1x')` lançam `PARSE`
  - `parseAction('calcula', 'media = (n1 + n2) / 2')` → `{verb:'calcula', variable:'media', expr}`; `('calcula', 'n1 * 2')` lança `PARSE` com mensagem contendo `resultado não guardado`; `('calcula','ou = 1')` lança `PARSE`
  - `parseAction('exibe', '"Total: " + total')` → `{verb:'exibe', expr}`; `parseAction('exibe', '')` lança `PARSE`
  - `parseAction('pula', 'x')` lança `PARSE`
  - `collectVariables(parseCondition('a < b e c = "x"'))` → `Set {'a','b','c'}`
- [ ] **Step 2: Rodar** `npm test` → FAIL.
- [ ] **Step 3: Implementar.** Lexer: identificador `[A-Za-z_][A-Za-z0-9_]*`; uma letra acentuada (`\p{L}` fora de A-Z, flag `u`) lança `PARSE` "Nomes de variável devem ser sem acento: …"; dígitos seguidos de letra (`1nota`) lançam `PARSE` "Nome de variável não pode começar com número"; `e`/`ou` viram tokens `and`/`or`; número `\d+(\.\d+)?`; se após um número vier `,` seguido de dígito, lançar `PARSE` "Use ponto para decimais: 0.5". Parser descendente recursivo: `or → and → compare → additive → multiplicative → unary → primary`. Em `parseCondition`, um parêntese pode abrir uma condição ou uma expressão: tente analisar como condição e, se não houver operador de comparação dentro, trate como expressão (backtracking pela posição do token). `parseAction('calcula')`: dividir no **primeiro** `=` que não faz parte de `==`/`!=`/`<=`/`>=`; lado esquerdo deve ser nome válido não reservado.
- [ ] **Step 4: Rodar** `npm test` → PASS.
- [ ] **Step 5: Commit** `feat: analisador da linguagem do aluno`

---

### Task 3: Avaliador

**Files:**
- Create: `src/lang/evaluator.js`
- Test: `tests/evaluator.test.js`

**Interfaces:**
- Consumes: `parseExpression`, `parseCondition`, `LangError`, `Value`.
- Produces: `evaluate(expr: Expr, env: Map<string, Value>): Value`; `evaluateCondition(cond: Cond, env: Map<string, Value>): boolean`.
- Erros: `UNDEFINED_VARIABLE` (com `variable`), `TYPE_MISMATCH`, `DIVISION_BY_ZERO`.

- [ ] **Step 1: Testes que falham** (helper `env({a: 1, nome: 'Ana'})` cria Map com `inferInput`-like Values):
  - `(n1 + n2) / 2` com n1=7, n2=8 → number 7.5; `n1 + n2 / 2` → 11
  - `7.5 % 2` → 1.5; `-a` → -1
  - `"a" + 1` → text `'a1'`; `nome + " Silva"` → text `'Ana Silva'`
  - `nome - 1` lança `TYPE_MISMATCH`; `-nome` lança `TYPE_MISMATCH`
  - `a / 0` e `a % 0` lançam `DIVISION_BY_ZERO`
  - `x + 1` com env vazio lança `UNDEFINED_VARIABLE` e `err.variable === 'x'`
  - condição `idade < 18 e responsavel >= 1`: (15,1) → true; (15,0) → false; (20,1) → false
  - `nome = "Ana"` → true; `nome < "Bruno"` → true (texto×texto permitido)
  - `idade = "18"` com idade=18 (number) lança `TYPE_MISMATCH`; `nome < 18` lança `TYPE_MISMATCH`
  - `nota > 3` com nota = text `'3,5'` lança `TYPE_MISMATCH` com mensagem contendo `use 3.5`
  - curto-circuito: `a > 5 e x = 1` com a=1 e `x` indefinida → false sem lançar; `a = 1 ou x = 1` → true sem lançar
- [ ] **Step 2: Rodar** `npm test` → FAIL.
- [ ] **Step 3: Implementar.** Mensagens: `TYPE_MISMATCH` cita os dois tipos em português ("Não dá para comparar texto com número").
- [ ] **Step 4: Rodar** `npm test` → PASS.
- [ ] **Step 5: Commit** `feat: avaliador de expressões e condições`

---

### Task 4: Modelo do diagrama

**Files:**
- Create: `src/model/diagram.js`
- Test: `tests/diagram.test.js`

**Interfaces:**
- Produces:
  - `createDiagram(): Diagram` (vazio, `id` aleatório via `crypto.randomUUID()`, settings padrão)
  - `addNode(d, type, props?: object): Node` (ids `n1, n2…` sem colisão com existentes)
  - `updateNode(d, id, patch: object): void`; `removeNode(d, id): void` (remove arestas ligadas); `removeEdge(d, id): void`; `getNode(d, id): Node|undefined`; `outgoing(d, id): Edge[]`; `incoming(d, id): Edge[]`
  - `newEdgeLabel(d, fromId): null | 'ask' | 'true' | 'false'` — `null` se origem não é losango; `'ask'` se losango sem saídas; o rótulo restante se tem uma
  - `connect(d, fromId, toId, label?): {ok:true, edge} | {ok:false, reason}` — reasons: `'SELF'`, `'BOTH_CIRCLES'`, `'DUPLICATE'`, `'ACTION_HAS_EXIT'`, `'DECISION_FULL'`, `'LABEL_REQUIRED'`, `'LABEL_TAKEN'`, `'INTO_START'`, `'FROM_END'`
  - `connectionMessage(reason): string` (frase em português para cada reason)
  - `addScenario(d, props): Scenario`; `updateScenario(d, id, patch)`; `removeScenario(d, id)`
  - `serialize(d): string`; `deserialize(json: string): Diagram` (lança `Error` com mensagem em português se `version !== 1` ou estrutura inválida)

- [ ] **Step 1: Testes que falham:**
  - `connect` start→action ok; action→start: inverte e cria start→action (se a action ainda não tem saída); end→action: inverte para action→end
  - mesmo nó → `SELF`; start↔end ou end↔end → `BOTH_CIRCLES`
  - segunda saída de action → `ACTION_HAS_EXIT`; aresta repetida igual → `DUPLICATE`
  - losango: primeira saída sem label → `LABEL_REQUIRED`; com `'true'` ok; segunda sem label recebe `'false'` automaticamente; segunda com `'true'` → `LABEL_TAKEN`; terceira → `DECISION_FULL`
  - `newEdgeLabel` retorna `'ask'`, depois `'false'` (após uma saída `'true'`), `null` para action
  - inversão que resultaria em start com entrada (ex.: action→start quando action já tem saída) → `ACTION_HAS_EXIT`
  - `removeNode` remove arestas ligadas
  - `deserialize(serialize(d))` deep-equal `d`; `deserialize('{"version":2}')` lança; `deserialize('lixo')` lança
- [ ] **Step 2: Rodar** `npm test` → FAIL.
- [ ] **Step 3: Implementar.** Normalize a direção antes das regras: se `from` é `end` ou `to` é `start`, troque.
- [ ] **Step 4: Rodar** `npm test` → PASS.
- [ ] **Step 5: Commit** `feat: modelo do diagrama e regras de conexão`

---

### Task 5: Análise e validador

**Files:**
- Create: `src/engine/analysis.js`, `src/engine/validator.js`
- Test: `tests/validator.test.js`

**Interfaces:**
- Consumes: modelo (Task 4), `parseAction`, `parseCondition`, `collectVariables`.
- Produces:
  - `nodeDefs(node): string[]` (variável de recebe/calcula; `[]` se texto inválido)
  - `nodeUses(node): string[]` (variáveis lidas por calcula/exibe/decision; `[]` se inválido)
  - `recebeVariables(d): string[]` (na ordem dos nós, sem repetição, só textos válidos)
  - `validate(d): Issue[]`; `hasErrors(issues): boolean`
- Códigos (severity): `NO_START` (error), `MULTIPLE_START` (error), `NO_END` (error), `ISOLATED` (error), `INVALID_TEXT` (error, mensagem do `LangError`; inclui verbo vazio/texto vazio/condição vazia), `ACTION_NO_EXIT` (error), `DECISION_NO_EXIT` (error), `DECISION_ONE_BRANCH` (**warning**), `NO_PATH_TO_END` (error), `DUPLICATE_RECEBE` (error, em cada nó repetido), `UNDEFINED_VARIABLE` (error: usada e nunca definida em nenhum nó), `MAYBE_UNDEFINED` (warning), `LOOP_NO_CHANGE` (warning).

- [ ] **Step 1: Testes que falham** (helper `build(spec)` monta diagrama a partir de lista curta):
  - diagrama válido start→recebe idade→decision `idade < 18` (true→exibe "menor"→end, false→exibe "maior"→end) → `[]`
  - sem start → `NO_START`; dois starts → `MULTIPLE_START`; sem end → `NO_END`
  - nó sem nenhuma aresta → `ISOLATED` com `nodeId`
  - action `calcula` com `n1 * 2` → `INVALID_TEXT`; action sem verbo → `INVALID_TEXT`
  - action sem saída → `ACTION_NO_EXIT`; losango sem saídas → `DECISION_NO_EXIT`
  - losango só com `true` → `DECISION_ONE_BRANCH` warning, e `hasErrors` é false se não houver outro problema
  - ciclo sem saída (A→B→A com B losango só true→A) alcançável do start → `NO_PATH_TO_END` nos nós do ciclo
  - dois `recebe idade` → `DUPLICATE_RECEBE` nos dois nós
  - `exibe total` sem nenhum nó definindo `total` → `UNDEFINED_VARIABLE`
  - `total` definido só no ramo true e usado depois da junção → `MAYBE_UNDEFINED` warning
  - contador: `calcula c = 0` → losango `c <= 10` (true→`calcula c = c + 1`→`exibe c`→volta ao losango; false→end) → sem issues
  - mesmo laço sem o `calcula c = c + 1` (só `exibe c`) → `LOOP_NO_CHANGE` warning no losango
- [ ] **Step 2: Rodar** `npm test` → FAIL.
- [ ] **Step 3: Implementar.** `NO_PATH_TO_END`: nós alcançáveis a partir do start que não alcançam nenhum end (busca reversa a partir dos ends). `MAYBE_UNDEFINED`: análise "definida em todos os caminhos" — `IN[n] = ∩ OUT[pred alcançáveis]`, `IN[start] = ∅`, `OUT[n] = IN[n] ∪ nodeDefs(n)`, inicializar `OUT` com o conjunto de todas as variáveis e iterar até estabilizar; para `calcula`, os usos são checados contra `IN` (antes da atribuição). `LOOP_NO_CHANGE`: componentes fortemente conexos (Tarjan); para cada losango num componente com ≥2 nós, se nenhuma variável da condição está em `nodeDefs` de algum nó do componente → warning. Mensagens em português, ex.: "Este losango tem só a saída true; se o resultado for false, a bolinha vai parar aqui."
- [ ] **Step 4: Rodar** `npm test` → PASS.
- [ ] **Step 5: Commit** `feat: validação estática do diagrama`

---

### Task 6: Interpretador passo a passo

**Files:**
- Create: `src/engine/interpreter.js`
- Test: `tests/interpreter.test.js`

**Interfaces:**
- Consumes: modelo, `parseAction`, `parseCondition`, `evaluate`, `evaluateCondition`, `inferInput`, `formatValue`, `LangError`.
- Produces: `createRun(d, opts?: {inputs?: Record<string,string>, stepLimit?: number}): Run`.
  - `Run.step(): RunEvent` — avança um elemento. Lança `Error` se chamado com `status` `'waiting'`, `'ended'` ou `'error'`.
  - `Run.provideInput(raw: string): void` — só quando `status === 'waiting'`.
  - `Run.status: 'ready'|'running'|'waiting'|'ended'|'error'`, `Run.env: Map<string,Value>`, `Run.outputs: string[]`, `Run.steps: number`.
  - `RunEvent`:
    - `{type:'visit', nodeId, viaEdgeId: string|null, assigned?: {name, value: Value}, output?: string, branch?: 'true'|'false'}`
    - `{type:'ask', nodeId, viaEdgeId, variable}` (status vira `'waiting'`; após `provideInput`, status `'running'` e o próximo `step()` segue a saída desse nó; o valor fica em `env`)
    - `{type:'end', nodeId, viaEdgeId, name: string}`
    - `{type:'error', code, message, nodeId, variable?}`
  - Códigos de erro: `UNMAPPED_SCENARIO`, `NO_PATH`, `STEP_LIMIT`, mais os do avaliador. `STEP_LIMIT` quando `steps` passaria de `stepLimit`.
  - `recebe` com `inputs[var]` definido e não vazio (string não vazia) usa `inferInput` e retorna `visit` com `assigned`; senão retorna `ask`.
  - Losango: o `visit` já traz `branch`; se não houver aresta com esse label, o mesmo `step()` retorna `{type:'error', code:'UNMAPPED_SCENARIO', nodeId}` com mensagem "Cenário não mapeado: não existe a saída false neste losango".
  - Primeiro `step()` retorna `visit` do start (`viaEdgeId: null`).

- [ ] **Step 1: Testes que falham** (helper `drain(run, answers=[])` chama `step` até `end`/`error`, respondendo `ask` com a fila `answers`, e retorna a lista de eventos):
  - maior/menor de idade com `inputs:{idade:'15'}` → outputs `['menor']`, último evento `end`
  - mesmo diagrama sem inputs → evento `ask` com `variable:'idade'`; `provideInput('20')` → outputs `['maior']`
  - losango só com `true` e idade 20 → `error` `UNMAPPED_SCENARIO` no losango
  - contador 0..10 exibindo `c` (laço com `c <= 10`, incremento antes do exibe) → outputs `['1',…,'11']` e `end` — (fiel ao fluxo do usuário: incrementa e depois exibe)
  - laço sem incremento → `error` `STEP_LIMIT`; com `stepLimit: 20`, `run.steps` ≤ 20 no erro
  - volta para `calcula c = 0` dentro do laço → `STEP_LIMIT` (recria a variável)
  - `exibe nome - 1` com nome texto → `error` `TYPE_MISMATCH` com `nodeId` do exibe
  - action sem saída (diagrama inválido, interpretador defensivo) → `error` `NO_PATH`
  - `recebe` num laço com `inputs` → reaproveita o mesmo valor; sem `inputs` → `ask` a cada passada
  - `step()` depois de `end` lança
- [ ] **Step 2: Rodar** `npm test` → FAIL.
- [ ] **Step 3: Implementar** como máquina de estados (nó atual + aresta de chegada); `LangError` do avaliador vira evento `error` com `nodeId` do nó atual.
- [ ] **Step 4: Rodar** `npm test` → PASS.
- [ ] **Step 5: Commit** `feat: interpretador passo a passo`

---

### Task 7: Cenários de teste

**Files:**
- Create: `src/engine/scenarios.js`
- Test: `tests/scenarios.test.js`

**Interfaces:**
- Consumes: `createRun`, `getNode`.
- Produces: `runScenario(d, scenario: Scenario): ScenarioResult` com
  `{status:'pass'|'fail'|'loop'|'error', outputs: string[], endName: string|null, error?: {code, message, nodeId, variable?}, mismatches: string[]}`.
  - Usa `d.settings.stepLimit`. `ask` durante cenário → `status:'error'`, `error.code:'MISSING_INPUT'`, `error.variable`, mensagem "O cenário não tem valor para nome".
  - `STEP_LIMIT` → `'loop'`; outros erros → `'error'`.
  - Comparação: cada saída e cada esperado com `trim()`, igualdade exata, mesma quantidade e ordem. `expectedEnd` (trim) só é comparado se não vazio, contra `name` do end. `mismatches` traz frases em português ("Esperava 'maior', saiu 'menor'", "Esperava terminar em 'Aprovado', terminou em 'Reprovado'", "Esperava 2 saídas, saíram 1").
  - Entradas extras no cenário (variáveis que não existem mais) são ignoradas.

- [ ] **Step 1: Testes que falham:** pass com idade 15 esperando `['menor']`; fail esperando `['maior']` (mismatches não vazio); espaços nas pontas não importam (`[' menor ']`); maiúsculas importam (`['Menor']` falha); `expectedEnd:'Menor'` confere com nome do end; `expectedEnd:''` ignora; laço infinito → `'loop'`; cenário sem `idade` → `'error'` com `MISSING_INPUT` e `variable:'idade'`; entrada extra `{idade:'15', velho:'x'}` → pass; saída numérica `0.1 + 0.2` esperada `['0.3']` → pass.
- [ ] **Step 2: Rodar** → FAIL. **Step 3: Implementar.** **Step 4: Rodar** → PASS.
- [ ] **Step 5: Commit** `feat: execução de cenários de teste`

---

### Task 8: Build, casca HTML, canvas e edição de nós

**Files:**
- Create: `build.mjs`, `src/ui/template.html`, `src/ui/styles.css`, `src/ui/geometry.js`, `src/ui/store.js`, `src/ui/canvas.js`, `src/ui/inspector.js`, `src/ui/app.js`
- Test: `tests/geometry.test.js`, `tests/build.test.js`

**Interfaces:**
- Produces:
  - `nodeSize(node): {w, h}` — start/end círculo r=18; action 160×56; decision 140×80 (losango)
  - `edgeEndpoints(fromNode, toNode): {x1,y1,x2,y2}` — reta entre centros recortada na borda de cada forma
  - `createStore(diagram): Store` com `get(): Diagram`, `update(fn: (d) => void): void` (chama ouvintes), `subscribe(fn): unsubscribe`, `selection: {nodeId|null, edgeId|null}`, `setSelection(sel)`, `issues: Issue[]` (recalculado com `validate` a cada update), `mode: 'edit'|'run'`
  - `createCanvas(svg: SVGSVGElement, store): Canvas` com `render()`, `highlight(nodeId, kind: 'error'|'warning'|'active'|null)`, `ballLayer: SVGGElement`, `toSvgString(): string` (SVG isolado para PNG)
  - `createInspector(el: HTMLElement, store): void`
  - Template: placeholders `/*__CSS__*/`, `/*__JS__*/`, e `<script id="diagram-data" type="application/json">null</script>`
  - Build: gera `dist/diagrama-de-atividades.html`; remove linhas `import … from …;` e a palavra `export ` no início de declarações; envolve em `(() => { … })();`
- UI desta task: barra com botões "Entrada", "Ação", "Condição", "Saída" que adicionam nó no centro visível; arrastar nó move; clique seleciona; `Delete`/`Backspace` remove selecionado (fora de inputs); painel lateral (inspector) edita: action → `<select>` recebe/calcula/exibe + campo de texto com dica por verbo (`idade`, `media = (n1 + n2) / 2`, `"Olá " + nome`); decision → campo condição; end → nome opcional. Issues do nó selecionado listadas no inspector; nós com erro com contorno vermelho, aviso amarelo. Texto do nó exibido dentro da forma (`recebe idade`, `calcula media = …`, condição no losango). Diagrama novo começa com um start e um end. Arestas ainda só renderizadas (criação é Task 9).

- [ ] **Step 1: Testes que falham:** `edgeEndpoints` entre dois actions lado a lado em (0,0) e (300,0) → `x1 === 80`, `x2 === 220`, `y1 === y2 === 0`; entre círculos verticais (0,0)/(0,100) → `y1 === 18`, `y2 === 82`; para losango (centro 0,0, 140×80) e alvo à direita → `x1 === 70`. `build.test.js`: roda `node build.mjs` via `execFileSync`, lê o HTML, confere que contém `id="diagram-data"`, que não contém `import ` nem `export ` fora de strings no JS extraído (regex `^\s*(import|export)\s` em modo multiline), e que o JS extraído compila com `new vm.Script(js)`.
- [ ] **Step 2: Rodar** → FAIL.
- [ ] **Step 3: Implementar** geometria, build, template, store, canvas, inspector, app (`app.js` cria diagrama novo e monta tudo).
- [ ] **Step 4: Rodar** `npm test` → PASS; `npm run build`.
- [ ] **Step 5: Verificar no navegador** (Playwright, `file://…/dist/diagrama-de-atividades.html`): adicionar uma ação e uma condição; arrastar; editar `calcula n1 * 2` → contorno vermelho e mensagem "resultado não guardado" no inspector; trocar para `media = n1 * 2` → mensagem muda para variável indefinida; apagar nó com Delete; console sem erros.
- [ ] **Step 6: Commit** `feat: editor visual com canvas SVG e inspector`

---

### Task 9: Conexões

**Files:**
- Create: `src/ui/connect.js`
- Modify: `src/ui/canvas.js`, `src/ui/app.js`, `src/ui/styles.css`

**Interfaces:**
- Consumes: `connect`, `newEdgeLabel`, `connectionMessage`, `edgeEndpoints`, store.
- Produces: `installConnect(canvas, store): void`.
- Comportamento:
  - **Arrastar:** cada nó tem uma "alça" (pequeno círculo na borda, visível no hover) — arrastar a partir da alça desenha uma linha tracejada do nó até o cursor; soltar sobre outro nó conecta; soltar no vazio cancela. Arrastar o corpo do nó continua movendo-o.
  - **Clique-clique:** clicar na alça (sem arrastar) entra em "modo conectar" com o nó de origem destacado e a linha seguindo o cursor; clicar em outro nó conecta; `Esc` ou clique no vazio cancela.
  - Se `newEdgeLabel` for `'ask'`, abrir um pequeno menu junto ao ponto de soltar com botões **true** / **false**; o restante é automático. O rótulo aparece no meio da linha.
  - Falha de `connect` mostra um aviso temporário (toast) com `connectionMessage(reason)`.
  - Clique numa linha seleciona; `Delete` remove.
  - Checkbox "Mostrar setas" (`settings.showArrows`) adiciona `marker-end` às linhas.
- [ ] **Step 1: Implementar.**
- [ ] **Step 2:** `npm test` (núcleo continua verde) e `npm run build`.
- [ ] **Step 3: Verificar no navegador:** conectar start→ação arrastando (linha visível durante o arraste); conectar ação→condição por clique-clique; da condição, primeira linha pergunta true/false, segunda recebe o rótulo restante; terceira mostra toast "Um losango só pode ter duas saídas"; arrastar de end para ação cria a aresta invertida; ligar setas e ver a direção; remover linha com Delete.
- [ ] **Step 4: Commit** `feat: conexões por arraste e clique-clique`

---

### Task 10: Execução animada

**Files:**
- Create: `src/ui/runner.js`
- Modify: `src/ui/app.js`, `src/ui/canvas.js`, `src/ui/styles.css`, `src/ui/template.html`

**Interfaces:**
- Consumes: `createRun`, `recebeVariables`, `validate`, `hasErrors`, `formatValue`, canvas (`ballLayer`, `highlight`, `edgeEndpoints`).
- Produces: `createRunner(el: HTMLElement, canvas, store): Runner` com `start(inputs?: Record<string,string>): Promise<RunEvent>` (resolve com o evento final; usado pelos cenários na Task 11) e `stop(): void`.
- Comportamento:
  - Painel "Executar": checkbox "Usar formulário" (`settings.useForm`); se ligado, um campo por `recebeVariables(d)`; botão **Executar**, **Parar**, slider de velocidade (duração por aresta 200–2000 ms, padrão 800).
  - Antes de rodar: se `hasErrors(validate(d))`, não roda e mostra "Corrija os erros marcados antes de executar" e destaca os nós; avisos aparecem mas não bloqueiam.
  - Durante: `store.mode = 'run'` (edição desabilitada: sem arrastar/conectar/apagar). Bolinha branca com contorno escuro anda pela aresta `viaEdgeId` (interpolação linear com `requestAnimationFrame`) e pousa no nó; nó atual com destaque `'active'`.
  - `visit` com `output` → linha no painel "Saída" e balão junto ao retângulo (some após ~2 s). `assigned` → painel "Variáveis" atualizado (nome, valor, tipo `número`/`texto`), com o valor alterado piscando.
  - `ask` → campo de entrada aparece junto ao nó do `recebe` com rótulo "Valor de idade"; Enter chama `provideInput` e continua.
  - `end` → mensagem "Fim" com nome do círculo, se houver. `error` → bolinha para no nó, destaque `'error'`, balão vermelho com `message`.
  - Campo vazio no formulário não é enviado em `inputs` (o `recebe` pergunta na hora).
- [ ] **Step 1: Implementar.**
- [ ] **Step 2:** `npm test` e `npm run build`.
- [ ] **Step 3: Verificar no navegador:** montar o exemplo maior/menor de idade; com formulário, idade 15 → bolinha vai pelo true, exibe "menor", termina; sem formulário → para no recebe, digitar 20 → segue pelo false; remover a saída false e rodar com 20 → para no losango com "Cenário não mapeado"; contador 0..10 → painel de variáveis muda a cada volta, 11 saídas; laço sem incremento → "Possível loop infinito"; tentar mover um nó durante a execução → não move.
- [ ] **Step 4: Commit** `feat: execução animada com bolinha, variáveis e saída`

---

### Task 11: Cenários (UI), persistência e exportação

**Files:**
- Create: `src/ui/scenarios-panel.js`, `src/ui/export.js`
- Modify: `src/ui/app.js`, `src/ui/store.js`, `src/ui/template.html`, `src/ui/styles.css`
- Test: `tests/export.test.js`

**Interfaces:**
- Consumes: `runScenario`, `addScenario/updateScenario/removeScenario`, `recebeVariables`, `serialize/deserialize`, runner, canvas `toSvgString`.
- Produces:
  - `embedDiagramJson(templateHtml: string, json: string): string` — substitui o conteúdo de `<script id="diagram-data" type="application/json">…</script>` por `json` com `<` escapado como `\u003c` (função pura, testável).
  - `readEmbeddedDiagram(): Diagram|null` (lê o script `diagram-data`; `null` se conteúdo `null`).
  - `exportHtml(store)`, `exportPng(canvas)`, `exportPdf()`, `exportJson(store)`, `importJson(file, store)`.
  - Store: autosave em `localStorage` na chave `diagrama-atividades:<id>` com `{savedAt, json}`, com debounce de 500 ms.
- Comportamento:
  - `app.js` guarda `const PAGE_TEMPLATE = '<!DOCTYPE html>\n' + document.documentElement.outerHTML` **na primeira linha executada**, antes de mexer no DOM. Carregamento: diagrama embutido (se houver) ou o autosave mais recente; se ambos têm o mesmo `id`, vale o de `savedAt` mais novo (embutido conta como mais antigo). Botão "Novo diagrama" (confirma antes de descartar).
  - Painel "Cenários": lista com nome e último resultado (✓ verde, ✗ vermelho, ∞ "loop infinito", ⚠ erro). Formulário de cenário: nome, um campo por `recebeVariables(d)`, saídas esperadas (uma por linha, **obrigatória** — salvar bloqueado se vazio), círculo final esperado (select com os nomes dos ends + "não conferir"), checkbox "Esconder saída esperada até executar". Botões: Executar (anima pelo runner com os inputs do cenário e mostra o resultado de `runScenario` com `mismatches`), Executar todos (sem animação, só resultados), Editar, Excluir.
  - Exportar: menu com **HTML** (download `diagrama.html` = `embedDiagramJson(PAGE_TEMPLATE, serialize(d))`), **PNG** (SVG → `Image` → `canvas` 2x → download), **PDF** (`window.print()` com CSS `@media print` mostrando só o diagrama), **JSON** (download) e **Importar JSON**.
- [ ] **Step 1: Testes que falham** (`tests/export.test.js`): `embedDiagramJson` com template contendo `<script id="diagram-data" type="application/json">null</script>` e JSON cujo texto inclui `</script><b>` → resultado contém o script uma única vez, não contém `</script><b>`, e `JSON.parse` do conteúdo extraído devolve o objeto original com o texto `</script><b>` intacto (`\u003c` é escape JSON válido); chamar `embedDiagramJson` de novo sobre o resultado continua com um único script `diagram-data`, agora com o novo JSON.
- [ ] **Step 2: Rodar** → FAIL. **Step 3: Implementar.** **Step 4:** `npm test` → PASS; `npm run build`.
- [ ] **Step 5: Verificar no navegador:** criar 3 cenários para maior/menor (um pass, um fail de propósito, um com idade vazia → ⚠ "O cenário não tem valor para idade"); recarregar a página → diagrama e cenários voltam (autosave); exportar HTML, abrir o arquivo baixado → diagrama, cenários e animação funcionam e é editável; nó com texto `exibe "</script>"` sobrevive à exportação; PNG baixado mostra o diagrama; PDF via impressão mostra só o diagrama; JSON exportado e importado em diagrama novo restaura tudo.
- [ ] **Step 6: Commit** `feat: cenários, autosave e exportação`

---

### Task 12: Revisão final e README

**Files:**
- Modify: `README.md`

- [ ] **Step 1:** README em português: o que é, como abrir (`npm run build` e abrir `dist/diagrama-de-atividades.html`), a linguagem do aluno (verbos, operadores, `e`/`ou`, exemplos incluindo a armadilha `n1 + n2 / 2`), lista de erros e o formato JSON `version: 1` (para o plugin da fase 2).
- [ ] **Step 2:** `npm test` → todos PASS; `npm run build` sem erros; percorrer no navegador os cenários de verificação das Tasks 8–11 de ponta a ponta e o checklist de Review Focus.
- [ ] **Step 3: Commit** `docs: README com a linguagem do aluno e formato do diagrama`
