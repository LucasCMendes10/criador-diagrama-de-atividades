# Criador de Diagrama de Atividades — Design

Data: 2026-12-18
Status: rascunho para aprovação

Legenda: itens marcados **[decisão do usuário]** foram decididos na conversa. Itens marcados **[minha decisão]** foram preenchidos por mim (Claude) como proposta e podem ser corrigidos.

---

## 1. Intenção e porquê

Uma plataforma de aprendizagem para alunos que estão começando em **lógica de programação**. O aluno desenha um diagrama de atividades, digita valores de entrada e **vê uma bolinha branca (o dado) percorrer o fluxo**, passando por ações e decisões até uma saída. O objetivo pedagógico é tornar visível e animado o ciclo "um sistema recebe entrada, processa e entrega saída", e fazer o aluno enxergar seus próprios erros de lógica (cenário não coberto, loop infinito, variável inexistente, tipos incompatíveis).

O desafio central do projeto é: **como o sistema entende o que o aluno escreveu** e **como aponta erros de lógica** sem que o aluno precise aprender uma linguagem de programação completa.

## 2. Objetivos, não-objetivos, anti-objetivos

**Objetivos**
- Editor visual intuitivo de diagrama de atividades, em um único arquivo .html.
- Execução animada do fluxo com interpretação real do que o aluno escreveu.
- Erros didáticos, claros e marcados no próprio diagrama.
- Cenários de teste definidos pelo aluno, com saída esperada, salvos junto do diagrama.
- Exportar como imagem, PDF (estáticos) ou .html (editável e com animação).
- (Fase 2) Plugin do Claude que gera o .html a partir de uma regra de negócio, com cenários prontos.

**Não-objetivos da v1**
- Plugin do Claude (fase 2; a v1 só precisa deixar o formato de dados estável para ele).
- Tipos além de número e texto (sem listas, objetos, booleano armazenável) **[decisão do usuário: sem listas]**.
- Atalhos como `contador++` ou `+=`: o aluno escreve `contador = contador + 1` **[decisão do usuário]**.
- Funções, subfluxos, paralelismo (fork/join), raias (swimlanes).
- Colaboração em tempo real, contas de usuário, backend.

**Anti-objetivos (seria fracasso mesmo funcionando)**
- Virar uma linguagem de programação disfarçada, com sintaxe que o aluno decora em vez de raciocinar.
- Esconder erros de lógica, tolerando fluxos incompletos em silêncio.
- Exigir instalação, servidor ou internet para usar um arquivo exportado.

## 3. Elementos do diagrama **[decisão do usuário]**

| Elemento | Forma | Função |
|---|---|---|
| Entrada | círculo verde | Início da execução. Exatamente um por diagrama. |
| Saída/encerramento | círculo vermelho | Encerra a execução. Pode haver vários. Pode ter nome opcional. Não exibe nada. |
| Ação | retângulo | Exatamente **uma** ação por retângulo (um verbo). |
| Condição | losango | Uma condição (uma ou mais comparações ligadas por `e`/`ou`), com **no máximo duas saídas**, rotuladas `true` e `false`. |

As conexões são linhas **sem ponta e sem seta** por padrão.

### 3.1 Regras de conexão
- **[decisão do usuário]** Direção guardada, desenhada sem seta. Um botão "mostrar setas" liga setas. A execução começa sempre no círculo verde.
- **[minha decisão]** A direção é a de quem criou a conexão (origem do arraste, ou primeiro elemento clicado). O círculo verde só aceita linhas saindo e o vermelho só linhas entrando; se o aluno conectar ao contrário, o sistema inverte sozinho.
- **[minha decisão]** Retângulo: exatamente uma linha de saída. Losango: duas linhas de saída (`true`, `false`). Qualquer elemento pode receber várias linhas de entrada (ramos que se encontram, laços que voltam).
- **[minha decisão]** Ao criar a primeira linha saindo de um losango o sistema pergunta se é `true` ou `false`; a segunda recebe o rótulo restante.

### 3.2 Como conectar (intuitivo, dois jeitos) **[decisão do usuário]**
1. **Clicar em um elemento e depois no outro**, criando a conexão.
2. **Segurar o clique em um elemento e arrastar até outro**, com a linha visível saindo do primeiro e seguindo o cursor até soltar sobre o segundo.

## 4. A "linguagem" do aluno

O aluno **não escreve código livre**. Cada retângulo tem um seletor de verbo (select) e campos específicos. O sistema só executa o que entende.

### 4.1 Verbos de ação **[decisão do usuário, detalhes por mim]**
- `recebe NOME` — pede/lê um valor e guarda na variável `NOME`.
- `calcula NOME = expressão` — avalia a expressão e guarda em `NOME`. Cria a variável se ela não existe. Exemplo: `media = (nota1 + nota2) / 2`. **[minha decisão]** Uma expressão sem atribuição não é permitida (erro de validação: "resultado não guardado").
- `exibe expressão ou "texto"` — escreve no painel de saída e em um balão junto ao retângulo. O fluxo pode continuar depois dele.

Novas ações podem ser adicionadas depois; o modelo deve permitir incluir verbos sem reescrever o interpretador.

### 4.2 Condição no losango **[decisão do usuário]**
O losango contém uma comparação, por exemplo `idade < 18`. Operadores de comparação: `=` (comparar; para o aluno iniciante), `==` (mesmo efeito de `=`), `!=`, `<`, `>`, `>=`, `<=`. Dentro de uma condição `=` **sempre compara**; atribuição só existe em `calcula`.

**Operadores lógicos [decisão do usuário]:** `e` e `ou` ligam comparações dentro do mesmo losango. Exemplo: `idade < 18 e responsavel >= 1`.
- **[minha decisão]** `e` tem precedência sobre `ou`, como no JS (`&&` sobre `||`). Parênteses são permitidos para agrupar: `(a < 1 ou b > 2) e c = 3`.
- **[minha decisão]** Avaliação em curto-circuito, como no JS: em `a e b`, se `a` for falso, `b` nem é avaliado; em `a ou b`, se `a` for verdadeiro, `b` nem é avaliado. Assim um erro de tipo ou variável inexistente do lado que não rodou não aparece.
- **[minha decisão]** `e` e `ou` são palavras reservadas, então não podem ser nomes de variável. Não há operador de negação (`nao`) na v1; o aluno usa `!=` ou o operador de comparação oposto.
- Cada lado de `e`/`ou` precisa ser uma comparação completa. Uma variável solta como condição (`se ativo`) é erro de validação, porque não existe tipo booleano.

### 4.3 Expressões **[decisão do usuário, detalhes por mim]**
- Operadores matemáticos dos mesmos do JS: `+ - * / %` e parênteses.
- **[minha decisão]** Precedência igual à do JS. `nota1 + nota2 / 2` **não** é a média, e isso é proposital: o aluno corrige com parênteses. Vale explicar isso na documentação ou em um cenário de exemplo.
- **[minha decisão]** `+` entre textos concatena. Os demais operadores exigem números.
- Variáveis podem aparecer em expressões, condições e no `exibe`. O sistema reconhece o nome em qualquer lugar do fluxo.
- Textos literais vão entre aspas.
- **[decisão do usuário]** Nomes de variável: só letras **sem acento** (`a-z`, `A-Z`), números e `_`, **sem começar por número**, como no código de verdade. `média` ou `1nota` dão erro explicando a regra. **[minha decisão]** Diferenciam maiúsculas de minúsculas.

### 4.4 Tipos **[decisão do usuário]**
O tipo é **inferido pelo valor digitado**: se o valor é um número válido vira número, senão vira texto. Comparar ou operar tipos incompatíveis (por exemplo `Ana < 18`) gera erro claro em tempo de execução.

## 5. Execução e animação

- A **bolinha branca** nasce no círculo verde e anda pelas linhas, de elemento em elemento.
- Em cada retângulo o interpretador executa a ação; em cada losango avalia a condição e segue pela linha `true` ou `false`.
- O ambiente de execução guarda as variáveis (nome, valor, tipo). **[minha decisão]** Um painel mostra as variáveis e seus valores atuais durante a execução, para o aluno ver os dados mudando.
- Controle de velocidade e botão de parar/reiniciar. **[minha decisão]** (execução passo a passo fica a cargo de quem for construir.)

### 5.1 Entrada de valores **[decisão do usuário]**
Uma opção que o aluno liga e desliga:
- **Com formulário:** o sistema lê todos os `recebe` do diagrama, monta um campo para cada variável, o aluno preenche tudo e executa.
- **Sem formulário:** a bolinha para em cada `recebe` e o aluno digita o valor naquele momento.
- **[minha decisão]** Com o formulário ligado, um campo deixado vazio faz a bolinha pedir o valor ao chegar no `recebe` correspondente.

## 6. Erros e validação

### 6.1 Validação estática (antes de rodar) **[decisão do usuário]**
Marcada em cima dos elementos:
- falta círculo verde, ou há mais de um;
- elemento solto (sem conexões);
- retângulo sem linha de saída; losango **sem nenhuma** saída (erro);
- losango com **só uma** das saídas `true`/`false`: apenas **aviso**, não bloqueia. Isso preserva a ideia original do usuário: o aluno pode rodar um fluxo incompleto e ver a bolinha parar com "Cenário não mapeado";
- caminho que não termina em círculo vermelho (todo caminho precisa terminar num círculo vermelho; **fim implícito não existe**);
- retângulo com verbo ou campos incompletos, ou `calcula` sem atribuição;
- **[minha decisão]** variável usada antes de qualquer lugar em que possa ser definida;
- aviso de laço: nenhuma ação do ciclo altera uma variável usada na condição do losango.

### 6.2 Erros em tempo de execução
A bolinha para no elemento e o erro aparece nele:
- **Cenário não mapeado:** o losango não tem a linha para o resultado obtido (`true` ou `false`).
- **Caminho sem fim:** a bolinha chega num retângulo sem saída.
- **Possível loop infinito:** passou de um limite de passos. **[minha decisão]** Limite padrão de 500 passos, configurável.
- **Variável não definida:** usada antes de ser criada nesse caminho.
- **Tipos incompatíveis** (texto < número, subtrair textos).
- **Divisão por zero.**
- (Não existe "valor de entrada inválido": qualquer valor digitado é número ou texto pela regra de inferência.)
- **[minha decisão]** Comparar número com texto (inclusive com `=`) é erro de tipos. Texto com texto pode ser comparado com todos os operadores (ordem alfabética).

### 6.3 Laços **[decisão do usuário]**
Um laço é um losango cuja saída volta para uma ação anterior. Não existe elemento de laço próprio. Não há como provar em geral que um laço termina, então a defesa é o limite de passos (principal) mais o aviso estático de 6.1.

## 7. Cenários de teste **[decisão do usuário]**

O aluno cria e salva cenários de teste; eles ficam dentro do arquivo e vão na exportação em .html.

Cada cenário tem:
- **nome**;
- **valores de entrada**, um por variável de `recebe`;
- **saída esperada** (obrigatória): a **lista de textos que o `exibe` deve mostrar, na ordem**;
- **círculo vermelho final esperado** (opcional): só é conferido se estiver preenchido. Exige que o aluno dê nome ao círculo vermelho.

Ao executar um cenário, o sistema preenche os campos de entrada, roda o fluxo e mostra **✓ ou ✗** comparando com o esperado. **[minha decisão]** O resultado esperado pode ficar escondido até a execução, para os cenários gerados pelo plugin não entregarem a resposta.

## 8. Exportar e salvar

- **Imagem (PNG) e PDF:** estáticos, sem animação. **[decisão do usuário]**
- **.html:** arquivo único, **editável e com animação**, que pode ser subido para um site ou salvo no computador. **[decisão do usuário]** Ele é uma cópia do próprio aplicativo com o diagrama e os cenários embutidos em JSON. **[minha decisão]**
- **[minha decisão]** O JSON do diagrama tem **campo de versão** e formato estável, porque o plugin da fase 2 vai gerá-lo.

## 9. Fase 2: plugin do Claude **[decisão do usuário, escopo futuro]**

O plugin recebe uma regra de negócio e gera o .html com o diagrama pronto. Pode gerar cenários prontos (com saída esperada) para o aluno escolher e testar, e o fluxo gerado continua editável. A v1 só precisa expor um formato de diagrama estável que o plugin consiga produzir.

## 10. Abordagens consideradas (como construir)

1. **Um único .html em JS puro, diagrama em SVG** — escolhida.
   - Sem build nem dependências; exportar é salvar uma cópia do arquivo com o JSON embutido; o plugin só precisa injetar JSON; o SVG facilita clique, arraste e exportação em imagem/PDF.
   - Custo: o código precisa de disciplina. Mitigação: dividir em módulos (interpretador, editor, animação, validação) e usar um script que junta tudo em um arquivo.
2. **React/Vue com build, empacotado num .html no final** — código mais organizado, mas exige ferramenta de build, e o plugin lidaria com um projeto mais pesado.
3. **Canvas em vez de SVG** — melhor desempenho em diagramas gigantes, que não é o caso, e pior para clicar em elementos e para exportar.

O usuário escolheu a abordagem 1.

## 11. O que fica para quem for construir

- Visual dos elementos, cores e tipografia, desde que respeitem círculo verde/vermelho, retângulo e losango.
- Formato exato do JSON (com versão) e organização dos módulos.
- Geração de PNG/PDF (bibliotecas ou impressão do navegador, mantendo o arquivo exportado sem dependências externas se possível).
- Execução passo a passo, desfazer/refazer e atalhos de teclado.
- Linguagem da interface: português do Brasil.
- Mensagens de erro exatas (devem ser curtas, em português e didáticas).

## 11.1 Decisões menores fechadas na revisão **[minha decisão, todas corrigíveis]**

**Validação e laços**
- Avisos (laço sem variável mudando, variável definida só em alguns caminhos) **não bloqueiam** a execução; erros de validação (6.1, demais itens) bloqueiam. Variável definida só em alguns caminhos é aviso, e o erro real aparece em tempo de execução se a bolinha passar por ali sem ela.
- Um ciclo que não consegue chegar a nenhum círculo vermelho é **erro** de validação.
- "Passo" é cada elemento visitado pela bolinha. O limite vale por execução (e, portanto, por cenário). Estourar o limite mostra um estado próprio "loop infinito" no resultado do cenário, distinto de ✗.

**Variáveis (decisão do usuário, detalhes por mim)**
- **Não existem listas.** Cada valor guardado é uma variável com nome próprio. Uma média de 3 notas usa 3 `recebe` com 3 nomes diferentes (`nota1`, `nota2`, `nota3`).
- **Não existem atalhos como `contador++` ou `+=`.** O aluno escreve `calcula contador = contador + 1`.
- Voltar (por um laço) para uma ação que cria uma variável **a recria**: o valor anterior é descartado e o novo valor vale dali em diante. Exemplo: um laço que volta para `calcula contador = 0` zera o contador de novo, e isso é um erro de lógica do aluno, não do sistema.
- **[minha decisão]** Dois elementos `recebe` não podem usar o mesmo nome (erro de validação). Já `calcula` pode atribuir várias vezes ao mesmo nome, e é assim que se faz `contador = 0` seguido de `contador = contador + 1`.
- **[minha decisão]** Por isso o cenário guarda **um valor por variável de `recebe`**, sem filas. Se a bolinha voltar a um `recebe` por causa de um laço: sem formulário, ela pede o valor de novo; com formulário, o valor do campo é reaproveitado. Quem quiser ler dados novos a cada volta usa o modo sem formulário.

**Linguagem**
- Em expressões e condições, cada lado de uma comparação pode ser uma expressão completa (`a + b > c`). Cada comparação tem seus próprios dois lados, e comparações são combinadas com `e`/`ou` (seção 4.2).
- Existe menos unário (`-x`). `%` funciona com decimais.
- **[decisão do usuário]** Decimais só com ponto, em expressões e na entrada digitada, para o aluno se acostumar com o código. `3,5` digitado é **recusado** na entrada (caixa de pergunta, formulário e cenários) com a mensagem "Para decimais, use ponto: 3.5"; numa expressão é erro com a mesma dica. (Revisão final: antes virava texto em silêncio e gerava erros confusos depois.) **[minha decisão]** Quando um erro de tipos envolver um texto que parece número com vírgula, a mensagem acrescenta a dica "'3,5' virou texto; use 3.5".
- Um valor digitado vira número se for um número válido; **aspas só existem dentro de expressões** (`"5"` ali é texto). Texto vazio é válido. Espaços nas pontas da entrada são removidos.
- `"a" + 1` concatena e dá `a1`. `-`, `*`, `/`, `%` com texto geram erro de tipos.
- Dentro de `calcula NOME = expressão`, o primeiro `=` é sempre a atribuição; o resto é expressão. Comparações só existem em losangos.
- Não usar `eval`: o interpretador tem analisador e avaliador próprios.

**Comparação dos cenários**
- Cada valor exibido é convertido para texto (números sem zeros à direita, com no máximo 10 casas decimais) e comparado de forma exata, diferenciando maiúsculas, depois de remover espaços nas pontas.

**Edição**
- Bloqueado pelo editor: terceira saída de um losango, segunda saída de um retângulo, ligar um elemento a si mesmo, duas linhas entre o mesmo par na mesma direção, ligar dois círculos entre si.
- Persistência: o editor faz **autosave no navegador (localStorage)**, e a forma oficial de guardar é exportar o .html (ou um JSON do diagrama).
- Ocultar a saída esperada é uma opção por cenário, e os cenários gerados pelo plugin podem já vir com ela ligada.

## 12. Pontos que ficam em aberto para reavaliar depois da v1
- Operador de negação (`nao`) nas condições.
- Booleanos, listas e outros verbos (`repete`, `pergunta`, etc.).
- Configuração do limite de passos para laços longos legítimos.
