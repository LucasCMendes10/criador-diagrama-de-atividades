# Plugin do Claude (fase 2): plano de implementação

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Um plugin (Claude Code e app do Claude) com a skill `criar-exercicio`, que transforma uma regra de negócio em `.html` da ferramenta (versão do professor e, se pedido, do aluno), conferido pelo código da própria ferramenta quando houver Node.

**Architecture:** `plugin/skills/criar-exercicio/` autossuficiente: `SKILL.md` + `referencias/` + `exemplos/` + `scripts/montar.py` (Python: confere a descrição, posiciona, monta o projeto e grava o HTML) + `scripts/verificar.mjs` e `scripts/engine.mjs` (Node: código da ferramenta) + `modelo/ferramenta.html` (build da ferramenta). `scripts/build-plugin.mjs` gera os arquivos derivados e os zips.

**Tech Stack:** Python 3 (só biblioteca padrão), Node 22 (ESM), `node --test`, `python3 -m unittest`, `zip`.

**Spec:** `docs/superpowers/specs/2026-12-22-plugin-claude-design.md`

## Global Constraints
- Python só com biblioteca padrão; Node sem dependências.
- Tudo o que a skill usa fica dentro de `plugin/skills/criar-exercicio/` (nada fora dela, nada da internet).
- Arquivos gerados (`engine.mjs`, `modelo/ferramenta.html`) são versionados; `npm run plugin` os atualiza.
- Formato do projeto: `version: 2` como no README (abas com `rule`, `nodes`, `edges`, `scenarios`; `settings.studentMode`).
- Embutir o JSON igual à ferramenta: trocar `<` por `\u003c` dentro de `<script id="diagram-data" type="application/json">`.
- Mensagens dos scripts em português, dizendo o que está errado e onde (id do passo, nome do cenário).
- Commits atômicos no `main`.

## Review Focus
1. Uma descrição com laço dentro de laço (tabuada completa 1..10 × 1..10) monta sem sobreposição e passa na conferência (teste na Task 3).
2. Texto com aspas, acentos e `<` / `</script>` na regra ou nos textos não quebra o HTML gerado (teste na Task 2).
3. Acrescentar a um arquivo existente não perde as abas que já estavam lá e recusa arquivo em modo aluno (teste na Task 2).
4. `verificar.mjs` reconhece um cenário que falha e um laço infinito e sai com código diferente de zero (teste na Task 1).
5. A versão do aluno sem diagrama ainda tem os cenários e a regra, e abre em modo aluno (teste na Task 2).

---

### Task 1: Código da ferramenta empacotado e `verificar.mjs`
**Files:** Create `scripts/build-plugin.mjs` (parte "engine"), `plugin/skills/criar-exercicio/scripts/verificar.mjs`, `plugin/skills/criar-exercicio/scripts/engine.mjs` (gerado); Test `tests/plugin-verificar.test.js`; Modify `package.json` (script `"plugin": "node build.mjs && node scripts/build-plugin.mjs"`).
**Interfaces:**
- `engine.mjs` (ESM gerado a partir de `src/lang/*`, `src/model/*`, `src/engine/*`, na ordem do `build.mjs`, com as mesmas remoções de `import`/`export`, e no fim `export { validate, hasErrors, runScenario, deserializeProject, serializeProject, readProjectHtml }`), onde `readProjectHtml(html)` extrai e lê o JSON embutido.
- `verificar.mjs <arquivo.html>`: imprime por aba `Aba: <nome>`, problemas (`erro:`/`aviso:` + mensagem + id) e cenários (`✓`/`✗ motivo`/`∞ laço infinito`/`⚠ erro`); sai com 1 se houver erro ou cenário que não passa, senão 0. Arquivo inválido: mensagem e saída 2.
- [ ] Testes que falham: `verificar aprova um projeto correto` (monta com `scripts/gerar-exemplos.mjs` as abas 1–4 num arquivo temporário → código 0, saída com `✓`); `verificar acusa cenário que falha e laço infinito` (aba "Desafio" → código 1 e `∞`; um cenário com saída esperada errada → `✗`); `verificar recusa arquivo que não é da ferramenta` (código 2).
- [ ] Implementar; `npm run plugin` gera `engine.mjs`; testes passam.
- [ ] Commit `feat: conferência do plugin com o código da ferramenta`.

### Task 2: `montar.py` — descrição → projeto → HTML
**Files:** Create `plugin/skills/criar-exercicio/scripts/montar.py`; Test `tests/plugin/test_montar.py`; `tests/plugin-python.test.js` (roda `python3 -m unittest discover tests/plugin` e falha se ele falhar).
**Interfaces:**
- CLI: `python3 montar.py DESCRICAO.json [--saida PASTA] [--nome ARQUIVO] [--aluno] [--sem-diagrama] [--adicionar-a EXISTENTE.html]`. Grava o HTML e imprime o caminho. Erros: mensagem e saída 1.
  - `--aluno`: `studentMode: true` e `hideExpected: true` em todos os cenários; nome padrão `<…> (aluno).html`.
  - `--sem-diagrama` (só com `--aluno`): abas sem `nodes`/`edges`.
  - `--adicionar-a`: lê o projeto embutido, acrescenta as abas (nome repetido ganha ` (2)`), grava arquivo novo; recusa `studentMode`.
- Funções: `conferir_descricao(desc) -> list[str]` (erros do spec), `posicionar(passos, ligacoes) -> dict[id, (x, y)]`, `montar_projeto(desc, aluno=False, sem_diagrama=False) -> dict`, `embutir(modelo_html, projeto) -> str`, `ler_projeto(html) -> dict`.
- Mapeamento: `entrada→start`, `acao→action` (`verbo`, `texto`), `condicao→decision` (`condition`), `saida→end`; ids dos nós `n1…` na ordem dos passos; ligações `e1…` com `label` true/false; cenários `{id, name, inputs, expectedOutputs, hideExpected}`; aba `{id: t1…, name: titulo, rule: regra}`; `settings: {showArrows: true, useForm: true, studentMode}`.
- Posição (spec): camadas pela maior distância da entrada sem contar voltas (voltas = ligações para um passo ainda na pilha da busca em profundidade); losango comum: true na coluna −1, false na +1 da linha seguinte; cabeça de laço: ramo do laço reto para baixo, ramo de saída na coluna +1 da mesma linha; junções na média das colunas de quem chega; colisão na mesma linha empurra para a direita; x = 360 + 240·coluna (mínimo 120), y = 60 + 120·linha.
- [ ] Testes que falham: `descricao correta não tem erros`; um teste por regra de recusa do spec (id repetido, ligação para id inexistente, tipo/verbo desconhecido, duas entradas, losango sem true/false, retângulo com duas saídas, cenário com entrada que não é receber); `posicao sem sobreposicao nos cinco exemplos` (caixas com os tamanhos da ferramenta 192×64, 168×88, 36); `ramo true à esquerda e false à direita`; `cabeça de laço: corpo abaixo e saída à direita na mesma linha`; `regra com </script> e aspas continua lendo igual` (embutir → ler_projeto devolve o mesmo projeto); `aluno sem diagrama tem regra e cenários e studentMode`; `adicionar mantém as abas e renomeia repetidas`; `adicionar recusa arquivo em modo aluno`.
- [ ] Implementar; testes passam (`npm test`).
- [ ] Commit `feat: montagem do exercício em Python (posição automática e HTML)`.

### Task 3: Exemplos no formato de descrição e teste de ponta a ponta
**Files:** Create `plugin/skills/criar-exercicio/exemplos/*.json` (as cinco abas de `gerar-exemplos.mjs` + "Tabuada completa" com laço dentro de laço); Test `tests/plugin-ponta-a-ponta.test.js`.
- [ ] Teste que falha: para cada exemplo (menos o "encontre o erro"), `montar.py` → `verificar.mjs` sai 0; o HTML abre com `deserializeProject` do `src/`; "encontre o erro" sai 1 com `∞`.
- [ ] Escrever os exemplos; teste passa.
- [ ] Commit `feat: exemplos de exercícios do plugin`.

### Task 4: `SKILL.md` e referências
**Files:** Create `plugin/skills/criar-exercicio/SKILL.md`, `referencias/linguagem.md`, `referencias/formato.md`.
- `SKILL.md` (frontmatter `name: criar-exercicio`, `description` que cite: criar exercício / diagrama de atividades / regra de negócio / cenários de teste / modo aluno): passo a passo — entender a regra (perguntar o que faltar), escrever a descrição, `montar.py`, `verificar.mjs` (se houver Node), corrigir até passar, perguntar sobre a versão do aluno (com ou sem diagrama), entregar e resumir; onde ficam os arquivos (diretório deste SKILL.md; `${CLAUDE_PLUGIN_ROOT}` no Claude Code); onde gravar (pasta atual no Claude Code, pasta de saídas no app); sem Node: avisar e pedir "Executar todos".
- `linguagem.md`: verbos, expressões, comparações, `e`/`ou`, regras de nomes e decimais, `+` com texto, formato dos números exibidos (até 10 casas, sem zeros à direita), ordem das contas, laços, armadilhas (sem `++`, sem `nao`, sem listas), o que a validação aponta.
- `formato.md`: a descrição do exercício (campos, regras de recusa, exemplo completo), opções do `montar.py`, saída do `verificar.mjs`.
- [ ] Conferir: um subagente novo, só com a skill, gera um exercício a partir de "Leia o peso e a altura, calcule o IMC e diga se está abaixo do peso (< 18.5), normal (< 25) ou acima" — o arquivo passa na conferência e abre na ferramenta.
- [ ] Commit `feat: skill criar-exercicio com guia da linguagem e do formato`.

### Task 5: Empacotamento e documentação
**Files:** Create `plugin/.claude-plugin/plugin.json`, `.claude-plugin/marketplace.json`; Modify `scripts/build-plugin.mjs` (copia `dist/diagrama-de-atividades.html` para `modelo/ferramenta.html`; zips `dist/plugin-diagrama-de-atividades.zip` e `dist/skill-criar-exercicio.zip`), `README.md` (seção "Plugin do Claude": instalar no Claude Code e no app, como pedir, o que sai).
- [ ] `npm run plugin` gera tudo; conferir o conteúdo dos zips (`unzip -l`); validar o plugin com `claude plugin validate` se o comando existir.
- [ ] Commit `feat: empacotamento do plugin para o Claude Code e o app`.
