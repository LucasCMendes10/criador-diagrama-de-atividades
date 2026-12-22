# Criador de diagrama de atividades

Ferramenta para quem está começando em lógica de programação. O aluno desenha um diagrama de atividades, escreve o que cada passo faz e **vê uma bolinha branca (o dado) percorrer o fluxo**, passando pelas decisões até a saída. Erros de lógica (cenário não mapeado, loop infinito, variável inexistente, tipos incompatíveis) aparecem marcados no próprio diagrama.

Tudo roda em **um único arquivo .html**, sem instalação e sem internet.

## Como usar

```bash
npm run build   # gera dist/diagrama-de-atividades.html
```

Abra `dist/diagrama-de-atividades.html` no navegador. `node scripts/gerar-exemplos.mjs` (depois do build) gera `dist/exemplos.html`, com cinco diagramas de exemplo em abas. Para rodar os testes: `npm test` (Node 22, sem dependências).

## Elementos

| Elemento | Forma | Para que serve |
|---|---|---|
| Entrada | círculo verde | Onde a bolinha nasce. Só uma por diagrama. |
| Ação | retângulo | Um passo: `receber`, `calcular` ou `exibir`. |
| Condição | losango | Uma condição com saídas `true` e `false`. |
| Saída | círculo vermelho | Fim do fluxo. **Só uma por diagrama**: todos os caminhos terminam nela. |

Um diagrama novo começa **vazio**: o aluno precisa lembrar de colocar a entrada e a saída (a falta delas só é avisada ao executar).

Para ligar, puxe uma das **alças amarelas** (nos quatro lados de cada elemento) até outro elemento, ou clique na alça e depois no outro elemento. A linha sai pelo lado da alça puxada e chega pelo lado do destino mais perto de onde você soltou. A primeira saída de um losango pergunta se é `true` ou `false`; a segunda recebe o rótulo que sobrou.

As linhas são desenhadas em **ângulo reto**: saem do meio dos lados do retângulo e das pontas do losango. Uma linha que volta para cima (laço) contorna pela esquerda, e as linhas automáticas desviam de elementos que estejam no caminho. As **setas vêm ligadas**; desligue em "Mostrar setas".

Os rótulos `true` e `false` ficam no meio da linha.

Para ajustar uma linha, clique nela: arraste as bolinhas das pontas para trocar o lado por onde ela sai ou chega, e o quadradinho do meio para mover o trecho do meio. "Voltar ao automático", no botão direito sobre a linha, desfaz esses ajustes.

## A tela

- **Barra de elementos** (esquerda): clique num elemento para colocá-lo no quadro. Parar o mouse sobre ele mostra para que serve e quantas linhas entram e saem. O botão "Recolher" deixa só os ícones.
- **Cabeçalho**: menu **Arquivo** (abre ao clicar ou ao passar o mouse) com Salvar projeto, Novo projeto, Abrir projeto e Trazer abas; **Exportar**; Desfazer, Refazer e "Mostrar setas". À direita, os botões grandes **▶ Executar** e **Cenários** (inseto) abrem o painel correspondente; clicar de novo fecha. A borda esquerda do painel pode ser puxada para deixá-lo mais largo ou mais estreito.
- **Editar um elemento**: dê um clique duplo nele e a janela de edição abre no centro da tela. O que você digita já vale na hora; "Salvar", Esc ou um clique fora fecham a janela.
- **Tamanho**: com um elemento selecionado, puxe os quadradinhos dos cantos. O texto da ação quebra em várias linhas quando cabe.
- **Saída da execução**: aparece em destaque no painel Executar e, ao terminar, num cartão sobre o quadro.

## Regra de negócio

O botão **Regra de negócio**, à esquerda de Executar, abre o texto que descreve o que o diagrama da aba atual deve fazer (num exercício, é o enunciado). Cada aba tem a sua regra.

- O texto aparece sempre formatado. Use os botões **N** e **I** (ou Ctrl+B e Ctrl+I) para negrito e itálico.
- **Inserir HTML** abre uma janela com o texto todo da regra em HTML (sem formatação, um bloco por linha). Lá você edita, escreve ou cola código HTML; ao salvar, o texto da regra é substituído pelo que estiver na janela.
- Texto colado em Markdown (`# título`, `**negrito**`, `*itálico*`, `- lista`, `` `código` ``, `[link](https://…)`) vira formatação; texto colado de páginas e documentos mantém a formatação básica.
- Só a formatação passa: títulos, listas, negrito, itálico, sublinhado, citações, código, links, tabelas, imagens e cores. Scripts, `iframe`, formulários e qualquer código que execute são removidos.
- Editar a regra entra no Ctrl+Z.

## Modo aluno

Para passar um exercício: escreva a regra (o enunciado) e os cenários de teste, e na janela **Exportar** escolha HTML e marque **Modo aluno**. No arquivo gerado:

- o painel da regra abre sozinho e a regra fica só para leitura;
- os cenários só podem ser executados (sem criar, editar ou excluir);
- as abas não podem ser criadas, renomeadas, duplicadas ou excluídas, e "Trazer abas" fica desligado;
- o diagrama vai do jeito que você deixou (vazio, pela metade ou com um erro de propósito) e o aluno pode editá-lo à vontade;
- "Salvar" mantém o modo aluno. Não existe opção para destravar: guarde o seu arquivo original.

A trava é da tela: quem abrir o HTML num editor de texto consegue mudar os dados.

## Selecionar, copiar e colar

- Clique seleciona um elemento; **Ctrl+clique** junta ou tira da seleção; arrastar no fundo vazio desenha um **retângulo de seleção**. **Ctrl+A** seleciona tudo e **Esc** limpa a seleção.
- Arrastar um elemento selecionado move todos os selecionados.
- **Ctrl+C**, **Ctrl+X** e **Ctrl+V** copiam, recortam e colam os elementos selecionados e as linhas entre eles, também de uma aba para outra. O botão direito abre o mesmo menu (e, numa linha, "Trocar true/false" e "Voltar ao automático"). Um círculo de saída não é colado numa aba que já tem um.
- Para **mover o quadro**, arraste com a **barra de espaço** apertada ou com o **botão do meio** do mouse. A roda do mouse dá zoom.

## Desfazer

**Ctrl+Z** desfaz e **Ctrl+Y** refaz (Cmd no Mac), também pelos botões "Desfazer" e "Refazer". Vale para tudo o que muda o projeto: elementos, linhas, textos, cenários, abas, configurações, Novo projeto, Abrir projeto e Trazer abas. Um arraste ou uma digitação seguida num campo é um passo só. Colar, recortar, mover vários, apagar vários e mudar o tamanho também entram. Dentro de um campo de texto, Ctrl+Z desfaz a digitação do próprio campo. A tecla Delete apaga os elementos ou a linha selecionada; os botões de excluir pedem um segundo clique. **Ctrl+S** salva o projeto.

## A linguagem do aluno

**Ações**

- `receber idade`: pede um valor e guarda na variável `idade`.
- `calcular media = (nota1 + nota2) / 2`: faz uma conta e guarda o resultado.
- `exibir "Olá, " + nome`: mostra um resultado.

**Condições**

- Comparações: `=` (ou `==`), `!=`, `<`, `>`, `<=`, `>=`.
- Para juntar comparações: `idade < 18 e responsavel >= 1`, `a > 1 ou b > 1`. O `e` vale antes do `ou`; use parênteses para mudar.

**Regras**

- Variáveis sem acento e sem começar com número (`nota_1` sim, `média` e `1nota` não).
- Decimais com ponto: `3.5`. Um valor digitado como `3,5` é recusado com a dica de usar ponto.
- O tipo vem do valor digitado: número ou texto. Comparar texto com número é erro.
- `+` com texto junta os textos; as outras contas só funcionam com números.
- Não existe `contador++`: escreva `calcular contador = contador + 1`.
- A conta segue a ordem da matemática: `nota1 + nota2 / 2` divide só a `nota2`. Para a média, use parênteses.

## Erros que o sistema aponta

Antes de executar (marcados no diagrama): mais de uma saída, elemento solto, retângulo sem saída, losango sem saída, caminho que nunca chega na saída, texto inválido, `receber` repetido, variável usada antes de ser criada. Quando um caminho não chega na saída, só o ponto onde ele quebra é marcado (o retângulo sem saída ou os losangos de um laço que nunca termina). Avisos não impedem a execução: losango com só uma saída, variável criada só em alguns caminhos, laço que nunca muda a condição, elemento que a bolinha nunca alcança.

Ao clicar em Executar, se falta a entrada ou a saída, a execução é bloqueada e o painel diz o que falta. Durante a execução (a bolinha para no elemento):

- **Cenário não mapeado**: o losango não tem a saída para o resultado.
- **Possível loop infinito**: um laço passou de **100 voltas** (a contagem é por laço e recomeça quando o laço termina, então um laço dentro de outro funciona normalmente) ou a bolinha passou por 10.000 elementos.
- **Variável não definida**, **tipos incompatíveis** e **divisão por zero**.

## Abas

Um projeto tem várias abas, cada uma com seu diagrama e seus cenários de teste. Na barra embaixo do quadro: **+** cria uma aba, duplo clique renomeia e o botão **⋯** renomeia, duplica ou exclui (pede um segundo clique). Durante a execução não dá para trocar de aba.

## Cenários de teste

No painel **Cenários** (botão do inseto), cada cenário guarda os valores de entrada e a saída esperada (o que cada `exibir` deve mostrar, na ordem; obrigatória). O resultado aparece como ✓ passou, ✗ falhou, ∞ loop infinito ou ⚠ erro, com a explicação.

## Salvar, exportar e abrir

- **Salvar projeto**: grava o projeto (todas as abas) **no arquivo que está aberto**. Na primeira vez, ou se o HTML foi aberto com duplo clique, pergunta onde salvar; depois grava sempre no mesmo arquivo. Isso funciona no Chrome e no Edge; no Firefox o navegador não permite, então é baixado um `projeto.html` novo. O arquivo abre em qualquer navegador, é editável e mantém a animação.
- **Exportar**: escolha as abas e o formato:
  - **HTML**: projeto só com as abas escolhidas;
  - **SVG** ou **PNG**: só o desenho, um arquivo por aba.
- **Abrir projeto**: abre um `.html` salvo pela ferramenta no lugar do projeto atual (pede um segundo clique); os próximos "Salvar" gravam nesse arquivo.
- **Trazer abas**: adiciona as abas de outro `.html` ao projeto atual, por exemplo para montar uma lista de exercícios.

O editor também salva sozinho no navegador enquanto você trabalha.

## Plugin do Claude: criar exercícios

O plugin `diagrama-de-atividades` (pasta `plugin/`) deixa o Claude criar exercícios a partir de uma regra de negócio. Ele gera o `.html` da ferramenta com o diagrama de resposta, a regra (o enunciado) e cenários de teste. Antes de entregar, confere tudo com o código da própria ferramenta e, se você pedir, também gera a versão do aluno.

**Instalar no Claude Code:**

```
/plugin install diagrama-de-atividades --marketplace LucasCMendes10/criador-diagrama-de-atividades
```

(Em versões mais antigas: `/plugin marketplace add LucasCMendes10/criador-diagrama-de-atividades` e depois `/plugin install diagrama-de-atividades@criador-diagrama-de-atividades`.)

**Instalar no app do Claude (claude.ai ou desktop):** gere os pacotes com `npm run plugin` e envie `dist/plugin-diagrama-de-atividades.zip` em *Adicionar > Enviar plugin*. Se a sua conta só aceitar skills, envie `dist/skill-criar-exercicio.zip` nas configurações de skills. A execução de código precisa estar ligada (*Configurações > Recursos*).

**Como pedir** (em português, do jeito que for natural):

- "Crie um exercício: leia a idade e diga se a pessoa pode votar (16 anos ou mais)."
- "Monte uma lista com 3 exercícios de laço de repetição, com versão do aluno sem diagrama."
- "Acrescente um exercício de média ponderada no arquivo lista-1.html."

**O que acontece:**

1. O Claude escreve o enunciado, monta o diagrama na linguagem do aluno e cria cenários para todos os caminhos e limites.
2. Confere o diagrama e roda os cenários com o código da ferramenta, corrigindo até tudo passar. No app do Claude, se o ambiente não tiver Node, ele avisa que não conferiu, e você confere abrindo o arquivo e clicando em **Executar todos**.
3. Pergunta sobre a versão do aluno, se você não tiver dito.

Os arquivos vão para a pasta atual (Claude Code) ou ficam para baixar na conversa (app). Para atualizar o plugin depois de mudar a ferramenta, rode `npm run plugin` e faça commit dos arquivos gerados em `plugin/`.

## Formato do projeto (versão 2)

Base para o plugin que vai gerar diagramas a partir de uma regra de negócio.

```json
{
  "version": 2,
  "id": "qualquer-id",
  "settings": { "showArrows": true, "useForm": true, "studentMode": false },
  "activeTabId": "t1",
  "tabs": [
    {
      "id": "t1",
      "name": "Maior de idade",
      "rule": "<p>Leia a <strong>idade</strong> e mostre se é maior de idade.</p>",
      "nodes": [
        { "id": "n1", "type": "start", "x": 360, "y": 96 },
        { "id": "n2", "type": "action", "x": 360, "y": 204, "verb": "receber", "text": "idade" },
        { "id": "n3", "type": "decision", "x": 360, "y": 324, "condition": "idade < 18" },
        { "id": "n4", "type": "action", "x": 192, "y": 444, "verb": "exibir", "text": "\"menor\"" },
        { "id": "n5", "type": "action", "x": 552, "y": 444, "verb": "exibir", "text": "\"maior\"" },
        { "id": "n6", "type": "end", "x": 360, "y": 576 }
      ],
      "edges": [
        { "id": "e1", "from": "n1", "to": "n2" },
        { "id": "e2", "from": "n2", "to": "n3" },
        { "id": "e3", "from": "n3", "to": "n4", "label": "true" },
        { "id": "e4", "from": "n3", "to": "n5", "label": "false" },
        { "id": "e5", "from": "n4", "to": "n6" },
        { "id": "e6", "from": "n5", "to": "n6", "fromSide": "bottom", "toSide": "right" }
      ],
      "scenarios": [
        { "id": "s1", "name": "Menor de idade", "inputs": { "idade": "15" },
          "expectedOutputs": ["menor"], "hideExpected": false }
      ]
    }
  ]
}
```

`rule` é a regra de negócio da aba em HTML (limpo ao mostrar) e `settings.studentMode` liga o modo aluno. `x` e `y` são o centro de cada elemento; `w` e `h` (opcionais) são a largura e a altura quando o tamanho foi mudado. Nas linhas, `fromSide`/`toSide` (`top`, `right`, `bottom`, `left`) e `mid` (posição do trecho do meio) são opcionais; sem eles a rota é automática. Para gerar um arquivo que a ferramenta abre, substitua o conteúdo de `<script id="diagram-data" type="application/json">` em `dist/diagrama-de-atividades.html` pelo JSON, trocando `<` por `\u003c`.

## Estrutura do código

- `src/lang/`: análise e avaliação da linguagem do aluno.
- `src/rule/`: Markdown colado e limpeza do HTML da regra de negócio.
- `src/model/`: o diagrama de cada aba, as regras de ligação e o projeto com as abas.
- `src/engine/`: validação, laços, interpretador passo a passo e cenários.
- `src/ui/`: quadro SVG, seleção, copiar e colar, rotas das linhas, abas, painéis, janela de edição, animação, salvar e exportar.
- `build.mjs`: junta tudo em `dist/diagrama-de-atividades.html`.
- `plugin/`: o plugin do Claude (skill `criar-exercicio`); `scripts/build-plugin.mjs` atualiza os arquivos gerados dele e os zips.
