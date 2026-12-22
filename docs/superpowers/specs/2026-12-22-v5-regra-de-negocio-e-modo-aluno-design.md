# Versão 5 — regra de negócio e modo aluno

## Por quê

O professor quer usar a ferramenta para passar exercícios. Cada diagrama passa a ter a **regra de
negócio** que ele representa — no exercício, ela é o **enunciado**. Ao exportar, o professor gera
uma versão **modo aluno**: o aluno lê a regra e roda os cenários de teste, mas não consegue mudar o
que o professor propôs (regra e cenários).

## Objetivos

1. Botão **Regra de negócio** no cabeçalho, à esquerda de **Executar**, que abre um painel com a
   regra da aba atual.
2. **Editor formatado** (o texto aparece sempre formatado, nunca como código):
   - botões **Negrito** e **Itálico** (e Ctrl+B / Ctrl+I);
   - botão **Inserir HTML**: abre uma janela onde a pessoa escreve ou cola código HTML; ao
     confirmar, o conteúdo entra formatado na posição do cursor;
   - texto colado em **Markdown** vira formatação;
   - texto colado de páginas e documentos mantém a formatação básica.
3. Opção **Modo aluno** ao exportar em HTML: no arquivo gerado, regra de negócio e cenários ficam
   só para leitura.

## Fora do escopo / o que não pode acontecer

- Continua um HTML único, sem dependências, offline.
- O diagrama vai sempre junto na exportação, do jeito que o professor deixou (o professor decide se
  deixa o diagrama vazio, pela metade ou com erro de propósito).
- A trava é da tela, não do arquivo: quem abrir o HTML num editor de texto consegue mudar os dados.
  Para a turma iniciante isso basta (dito ao professor).
- HTML inserido ou colado nunca executa código: scripts, eventos (`onclick`…), `javascript:`,
  `<iframe>`, `<style>`, `<form>` etc. são descartados.
- Ctrl+Z continua desfazendo tudo o que o usuário faz, incluindo editar a regra.

## Abordagem

Editor formatado (escolha do professor) com `contenteditable`, guardando a regra como **HTML limpo**
(lista de etiquetas e atributos permitidos). Descartado: editor em Markdown com prévia (o professor
editaria "código"). O HTML entra por um botão próprio com janela, e não por um modo de código no
editor (escolha do professor).

## Decisões

### Dados
- Cada aba ganha `rule` (texto HTML limpo, `''` quando vazia). Duplicar aba, Trazer abas e
  Exportar levam a regra junto. Arquivos antigos abrem com `rule: ''`.
- Ao abrir um arquivo, a regra passa de novo pela limpeza (o arquivo pode ter sido mexido à mão).
- `settings.studentMode` (booleano, padrão `false`) marca o projeto em modo aluno.
- Formato continua `version: 2` (campos novos opcionais).

### HTML permitido (*minha decisão*)
- Etiquetas: `p, br, div, span, strong, b, em, i, u, s, h1–h4, ul, ol, li, blockquote, pre, code,
  a, table, thead, tbody, tr, th, td, hr, img`.
- Atributos: `href` em `a` (só `http:`, `https:`, `mailto:`; abre em nova aba com
  `rel="noopener noreferrer"`), `src` e `alt` em `img` (só `https:` e `data:image/png|jpeg|gif|webp`;
  `data:image/svg+xml` não, porque pode carregar script; sem limite de tamanho, o arquivo é local),
  `colspan/rowspan` em células, e `style` com só estas propriedades: `color`, `background-color`,
  `font-weight`, `font-style`, `text-decoration`, `text-align`, `font-size` (valores sem `url(`
  nem `expression`; `font-size` só em `px`, `em`, `rem` ou `%`).
- Etiqueta não permitida: some a etiqueta, fica o texto de dentro; exceto `script, style, iframe,
  object, embed, form, input, button, textarea, select, link, meta`, que somem com o conteúdo.

### Markdown colado (*minha decisão* sobre o que é reconhecido)
- Ao colar texto que tenha marcas de Markdown e venha **sem formatação de verdade** (sem HTML na
  área de transferência, ou com um HTML que só tem `div`, `span`, `p`, `br`, `pre`, `code` e
  estilos — como o que editores de código como o VS Code colocam), converte: `#`/`##`/`###` títulos, `**negrito**`, `*itálico*`/`_itálico_`, `` `código` ``,
  blocos ```` ``` ````, listas `-`/`*`/`1.`, `> citação`, `[texto](link)`, linha em branco separa
  parágrafos. Texto sem marcas é colado como texto comum.
- Colar com formatação (de página ou documento) usa o HTML da área de transferência, limpo.

### Painel da regra
- Terceiro painel à direita (junto de Executar e Cenários; um aberto por vez; mesma largura
  ajustável). Título "Regra de negócio".
- Barra do editor: **N** (negrito), **I** (itálico), **Inserir HTML**. Botões mostram o estado
  (negrito ativo etc.).
- Regra vazia mostra uma dica dentro do editor: "Descreva a regra de negócio que este diagrama
  representa."
- Janela **Inserir HTML** (ajustada a pedido do professor): abre com **o texto todo da regra em
  HTML**, sem formatação, um bloco por linha; botões **Salvar** e **Cancelar**; Esc cancela. Salvar
  substitui a regra inteira pelo conteúdo da janela (depois de limpo), num passo do desfazer.
- Desfazer: digitar na regra é agrupado por aba (`regra:<tabId>`, janela de 1 s, como os outros
  campos). Dentro do editor, Ctrl+Z desfaz a digitação do próprio editor (como nos campos de
  texto); fora dele, o Ctrl+Z da ferramenta volta a regra. As duas histórias são separadas, e
  tudo bem: a da ferramenta é a que vale ao sair do editor. **Inserir HTML**, negrito/itálico pelos
  botões e colar são, cada um, um passo próprio do desfazer da ferramenta (não se juntam com a
  digitação).
- Trocar de aba mostra a regra da nova aba.

### Botão no cabeçalho
- "Regra de negócio" com ícone de documento, mesmo estilo dos botões grandes, à esquerda de
  Executar. Abaixo de 860 px fica só o ícone (como os outros).

### Modo aluno
- Na janela de Exportar, com formato HTML: caixa **"Modo aluno: regra de negócio e cenários só
  para leitura"** (desmarcada). Some para SVG/PNG. Num projeto que já está em modo aluno, a caixa
  aparece marcada e travada.
- O arquivo gerado tem `settings.studentMode = true` e **abre com o painel da regra aberto**.
- No modo aluno:
  - Regra: só leitura (sem barra de edição; links funcionam).
  - Cenários: somem "Novo cenário", "Editar" e "Excluir"; ficam "Executar" e "Executar todos".
    A saída esperada escondida continua escondida até executar.
  - Abas: não dá para criar, renomear, duplicar nem excluir (excluir apagaria regra e cenários).
  - Arquivo: "Trazer abas" desligado; "Salvar" grava mantendo o modo aluno; "Novo projeto" e
    "Abrir projeto" funcionam (abrem outro projeto, sem modo aluno, a não ser que o arquivo aberto
    esteja em modo aluno).
  - O diagrama continua livre: o aluno desenha, edita, executa, copia e cola.
  - Um aviso discreto no topo do painel da regra: "Enunciado do professor (só leitura)"; no painel
    de cenários: "Cenários definidos pelo professor".
- Não existe "destravar" pela tela (o aluno destravaria). O professor guarda o arquivo original.
- O desfazer nunca liga ou desliga o modo aluno do projeto aberto: o modo é do arquivo, e no modo
  aluno a regra e os cenários não mudam, então o histórico só tem passos do diagrama e das abas.
  Desfazer um "Abrir projeto" volta para o projeto anterior inteiro (com o modo que ele tinha).
- Exportar em modo aluno com regra vazia ou sem cenários é permitido; o painel mostra
  "O professor não escreveu a regra de negócio deste exercício."
- O arquivo do aluno abre com o painel da regra aberto em qualquer largura de tela.

## O que fica para quem constrói
- Estrutura dos módulos (editor, limpeza de HTML, conversor de Markdown), nomes de classes,
  ícone do botão, estilos do texto formatado.
