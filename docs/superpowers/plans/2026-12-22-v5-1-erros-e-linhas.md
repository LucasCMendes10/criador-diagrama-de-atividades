# Versão 5.1 — erros e linhas: plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task.

**Goal:** Os quatro itens do spec: erro só onde o caminho quebra, aviso de elemento inalcançável, resposta vazia recusada e linhas automáticas que desviam de elementos.

**Architecture:** Validação em `src/engine/validator.js` (puro, testado); regra da resposta em `src/lang/values.js` (pura) usada pela janela de valor em `src/ui/runner.js`; desvio em `computeRoutes` de `src/ui/geometry.js` (puro, testado).

**Tech Stack:** JS puro, `node --test`.

**Spec:** `docs/superpowers/specs/2026-12-22-v5-1-erros-e-linhas-design.md`

## Global Constraints
- Mensagens exatamente como no spec.
- Linhas com `fromSide`, `toSide` ou `mid` não mudam de rota.
- Commits atômicos no `main`.

## Review Focus
1. Diagrama correto continua sem nenhum problema (teste com os diagramas de exemplo dos testes).
2. Laço de repetição normal (com saída) não ganha `NO_PATH_TO_END` nem `UNREACHABLE`.
3. Rotas que já não atravessam nada continuam idênticas (testes de rota existentes).

---

### Task 1: Validação — erro só onde quebra e aviso de inalcançável
**Files:** `src/engine/validator.js`, `tests/validator.test.js`
- [ ] Testes que falham: `ciclo sem saída marca só o losango do laço` (atualiza o teste atual: `NO_PATH_TO_END@b` com a mensagem do laço, sem `@a`, e `UNREACHABLE@z` aviso); `beco sem saída não pinta o caminho anterior` (s→a→b, b sem saída: só `ACTION_NO_EXIT@b`); `laço sem losango marca todos os elementos dele`; `elemento ligado mas fora do caminho da entrada é aviso UNREACHABLE` (não bloqueia: `hasErrors` falso); `diagramas corretos continuam sem problemas` (idade e contador).
- [ ] `npm test` → falham. Implementar `checkPaths` com componentes fortemente conexos do subgrafo travado e `checkReachability`. `npm test` → passa.
- [ ] Commit `feat: erro só onde o caminho quebra e aviso de elemento que a bolinha não alcança`.

### Task 2: Resposta vazia
**Files:** `src/lang/values.js`, `src/ui/runner.js`, `tests/values.test.js`
- [ ] Teste que falha: `askProblem recusa resposta vazia` (`askProblem('')` e `askProblem('  ')` → `'Digite um valor para continuar'`; `askProblem('3,5')` → mensagem da vírgula; `askProblem('3')` → `null`).
- [ ] Implementar `askProblem(raw)` em `values.js`; a janela de valor usa `askProblem` no lugar de `inputProblem`. Conferir no navegador.
- [ ] Commit `feat: janela de valor não aceita resposta vazia`.

### Task 3: Linhas desviam de elementos
**Files:** `src/ui/geometry.js`, `tests/geometry.test.js`
- [ ] Testes que falham: `linha automática desvia de um elemento no caminho` (a(0,0)→b(0,400), c(0,200) sem ligação: nenhum trecho atravessa a caixa de c, rota ortogonal); `linha ajustada à mão não desvia` (mesma cena com `toSide: 'top'` e `fromSide: 'bottom'`: continua reta).
- [ ] Implementar em `computeRoutes`: `crossesNodes(points, boxes)`; para rota automática que atravessa, gerar candidatos (lados permitidos × mids antes/depois das caixas atravessadas), escolher o mais curto sem cruzamento.
- [ ] `npm test` passa; conferir no navegador com os exemplos.
- [ ] Commit `feat: linhas automáticas desviam de elementos no caminho`.

### Task 4: Pendências e README
- [ ] Marcar os quatro itens como feitos em `docs/pendencias.md` (remover), README: aviso de inalcançável na lista de avisos. Build e exemplos. Commit `docs: versão 5.1`.
