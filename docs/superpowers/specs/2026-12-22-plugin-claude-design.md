# Fase 2 — plugin do Claude que cria exercícios

## Por quê

O professor descreve uma regra de negócio ao Claude e recebe o arquivo `.html` da ferramenta pronto:
diagrama de resposta, regra de negócio (o enunciado) e cenários de teste com saídas esperadas — e,
se quiser, a versão do aluno em modo aluno. Tira do professor o trabalho de montar cada exercício.

## Objetivos

1. Funcionar no **Claude Code** (plugin instalado pelo repositório do GitHub) e no **app do Claude**
   (claude.ai / desktop, plugin enviado como zip) — **o mesmo plugin** (escolha do professor).
2. A partir de uma regra de negócio em linguagem natural, gerar:
   - a **regra** formatada (HTML simples) para o painel Regra de negócio;
   - o **diagrama** na linguagem do aluno (só `receber`, `calcular`, `exibir`; condições com
     comparações, `e`, `ou`; variáveis sem acento e sem começar com número; decimais com ponto; uma
     entrada e uma saída; laços quando a regra pede repetição);
   - **cenários** com saídas esperadas cobrindo todos os caminhos e os valores de limite.
3. **Conferir antes de entregar**, com o código da própria ferramenta (validador + interpretador),
   sempre que houver Node: sem erros no diagrama e todos os cenários passando; se algo falhar, o
   Claude corrige e confere de novo.
4. Entregar a **versão do professor** e, se o professor quiser, a **versão do aluno**.
5. Vários exercícios de uma vez (uma aba cada) e **acrescentar** exercícios como abas novas num
   `.html` que o professor já tem.

## Fora do escopo / o que não pode acontecer

- Reescrever o validador ou o interpretador em outra linguagem (escolha do professor: a conferência
  usa o mesmo código da ferramenta; sem Node, o Claude avisa que não conferiu).
- O Claude calcular coordenadas na mão (costuma sair sobreposto): a posição é de um script.
- Usar recursos da linguagem que a ferramenta não tem (listas, `++`, `nao`, booleanos, outros verbos).
- O arquivo gerado depender de internet ou de qualquer coisa fora dele.

## Abordagem

Um plugin com **uma skill** (`criar-exercicio`):
- **Montagem em Python** (roda nos dois lugares): recebe uma descrição simples do exercício em JSON
  (escrita pelo Claude), confere a estrutura, posiciona os elementos sozinha e grava o `.html`
  embutindo o projeto no modelo da ferramenta.
- **Conferência em Node** com o código da ferramenta empacotado num módulo só (`engine.mjs`), gerado
  a partir de `src/` pelo build do plugin.
- Descartado: reescrever a conferência em Python (≈1.500 linhas duplicadas que podem divergir).

## Decisões

### Onde fica e como se instala
- Pasta `plugin/` neste repositório, com `.claude-plugin/plugin.json` (nome
  `diagrama-de-atividades`) e `skills/criar-exercicio/`.
- `.claude-plugin/marketplace.json` na raiz do repositório, apontando para `./plugin`, para instalar
  no Claude Code com `/plugin marketplace add LucasCMendes10/criador-diagrama-de-atividades` e
  `/plugin install diagrama-de-atividades@<marketplace>`.
- `npm run plugin` (script `scripts/build-plugin.mjs`): roda o build da ferramenta, copia
  `dist/diagrama-de-atividades.html` para a skill, gera `engine.mjs` e o zip
  `dist/plugin-diagrama-de-atividades.zip` para enviar no app. Os arquivos gerados dentro de
  `plugin/` são versionados (quem instala pelo GitHub não roda build).
- A skill encontra seus arquivos pelo diretório do próprio `SKILL.md` (no Claude Code também vale
  `${CLAUDE_PLUGIN_ROOT}`; no app essa variável não existe). *Minha decisão:* a pasta da skill é
  **autossuficiente** (modelo HTML, `engine.mjs`, scripts e referências dentro dela), e o build gera
  dois zips: o do **plugin** (`plugin-diagrama-de-atividades.zip`, para "Enviar plugin" no app) e o
  só da **skill** (`skill-criar-exercicio.zip`, com a pasta da skill na raiz, para contas que só
  aceitam skills).

### Descrição do exercício (o que o Claude escreve)
JSON com uma lista de exercícios; cada um:
```json
{
  "titulo": "Pode votar?",
  "regra": "<p>Leia a <strong>idade</strong> …</p>",
  "passos": [
    { "id": "inicio", "tipo": "entrada" },
    { "id": "ler", "tipo": "acao", "verbo": "receber", "texto": "idade" },
    { "id": "teste", "tipo": "condicao", "condicao": "idade >= 16" },
    { "id": "sim", "tipo": "acao", "verbo": "exibir", "texto": "\"pode votar\"" },
    { "id": "nao", "tipo": "acao", "verbo": "exibir", "texto": "\"não pode votar\"" },
    { "id": "fim", "tipo": "saida" }
  ],
  "ligacoes": [["inicio", "ler"], ["ler", "teste"], ["teste", "sim", "true"],
               ["teste", "nao", "false"], ["sim", "fim"], ["nao", "fim"]],
  "cenarios": [
    { "nome": "Com 16 anos", "entradas": { "idade": "16" }, "saidas": ["pode votar"] }
  ]
}
```
- A montagem recusa, com mensagem clara: ids repetidos, ligação para id inexistente, tipo ou verbo
  desconhecido, mais de uma entrada/saída, losango sem as saídas `true` e `false`, retângulo com mais
  de uma saída, cenário com entrada que não é um `receber` do diagrama.

### Posição automática
- De cima para baixo a partir da entrada; linhas de volta (laço) não contam para a altura.
- Saída `true` à esquerda e `false` à direita do losango; caminhos que se juntam ficam no meio dos
  que chegam; elementos na mesma linha não se sobrepõem.
- *Minha decisão:* losango que é **cabeça de laço** (um dos caminhos volta para ele): o caminho do
  laço segue reto para baixo na mesma coluna e o caminho de saída vai para a direita, na mesma
  linha do losango (como "Contador de 1 a 10" e "Tabuada" nos exemplos).
- Grade da ferramenta: colunas a cada 240 px, linhas a cada 120 px, centro inicial (360, 60).
- Referência: as cinco abas de `scripts/gerar-exemplos.mjs` passam a ser os testes da posição (sem
  sobreposição, mesma organização de linhas e colunas).

### Testes (*minha decisão*)
- Testes em Python (`unittest`, sem dependências) para a montagem: conferência da descrição,
  posição (sem sobreposição; linhas descendo pelos caminhos; laço e ramos como acima) e leitura e
  escrita do projeto embutido.
- Teste em Node que monta os cinco exemplos com o script Python, confere com `verificar.mjs` e abre
  o projeto com o código da ferramenta (`deserializeProject`) — tudo passa.
- `npm test` roda os dois.
- As linhas são desenhadas pela própria ferramenta (rotas automáticas, que desviam de elementos).

### Saída
- Sempre a versão do professor (`<titulo>.html`, ou `exercicios.html` se forem vários).
- O Claude **pergunta** se o professor quer a versão do aluno e, se sim, se o diagrama vai junto ou
  se o aluno começa do zero (decisão do professor, como na exportação). Versão do aluno:
  `studentMode: true`, saídas esperadas escondidas até executar, nome `<…> (aluno).html`.
- Acrescentar a um arquivo existente: lê o projeto embutido, junta as abas (nome repetido ganha
  " (2)"), grava um arquivo novo ao lado (não sobrescreve sem o professor pedir). Recusa arquivo em
  modo aluno (como o "Trazer abas").
- No Claude Code os arquivos vão para a pasta atual (ou a que o professor disser); no app, para a
  pasta de saída que o ambiente usa para arquivos baixáveis (não documentada; a skill orienta o
  Claude a usar a pasta de saídas do ambiente e a mostrar o arquivo para baixar).

### Conferência
- `node verificar.mjs <arquivo.html>`: para cada aba, mostra os erros e avisos do validador e o
  resultado de cada cenário (passou / falhou com o motivo / laço infinito / erro).
- *Minha decisão:* `verificar.mjs` termina com código diferente de zero se houver **erro** do
  validador ou cenário que não passa; avisos são listados mas não mudam o código. A skill manda
  corrigir também os avisos (elemento inalcançável, laço que não muda a condição, losango com uma
  saída, variável talvez indefinida), exceto quando o professor pediu um exercício com erro de
  propósito.
- Python é garantido nos dois lugares; Node é garantido só no Claude Code (no app, usar se existir).
- Sem Node: o Claude diz claramente que não conferiu e pede para o professor abrir o arquivo e
  clicar em "Executar todos" no painel Cenários.

### Conhecimento da skill
- `SKILL.md` curto com o passo a passo; referências separadas: `linguagem.md` (a linguagem do aluno,
  com exemplos e armadilhas — ordem das contas, `+` com texto, decimais com ponto, formato dos
  números exibidos), `formato.md` (a descrição do exercício) e `exemplos/` (as cinco abas de exemplo
  no formato de descrição).
- Escrita da regra: enunciado para iniciantes, em português, dizendo o que ler, o que calcular e o
  que mostrar (textos exatos entre aspas), sem entregar o diagrama.

## O que fica para quem constrói
- Nomes internos dos scripts e funções, detalhes do algoritmo de posição, formato exato do
  relatório da conferência.
