# Versão 4 — nova disposição da tela e edição em grupo

## Por quê

O professor usou a versão 3 com a turma e quer a tela parecida com a do draw.io, que os alunos
já conhecem. O quadro ganha espaço; as ferramentas ficam onde se espera (elementos à esquerda,
arquivo no topo, executar no canto); editar fica mais rápido (copiar, colar, vários de uma vez,
mudar tamanho). A saída da execução, que é o que o aluno quer ver, precisa chamar mais atenção.

## Objetivos

1. **Copiar, recortar e colar** (Ctrl+C, Ctrl+X, Ctrl+V e menu do botão direito).
2. **Seleção de vários elementos**: Ctrl+clique e retângulo de seleção.
3. **Barra de elementos na lateral esquerda**, recolhível (aberta: ícone + nome; fechada: só
   ícones, ainda clicáveis). Parar o mouse sobre um item mostra uma descrição com as regras de
   entrada e saída.
4. **Edição do elemento num modal central** (no lugar do painel "Elemento").
5. **Novo cabeçalho**: à esquerda o menu **Arquivo** (abre ao clicar ou ao passar o mouse) com
   Salvar, Novo projeto, Abrir projeto e Trazer abas; ao lado, **Exportar**; o título
   "Diagrama de atividades" vai para a direita.
6. **Executar (play) e Cenários (inseto)** viram botões grandes no topo direito; cada um abre o
   painel que já existe, com largura ajustável entre um mínimo e um máximo.
7. **Saída da execução com destaque**.
8. **Mudar o tamanho dos elementos** puxando pelos cantos.
9. **Escolha true/false** com borda verde (true) e vermelha (false); **rótulo true/false no meio
   da linha**.

## Fora do escopo / o que não pode acontecer

- Nada de dependências ou biblioteca de interface: continua um HTML único que abre offline.
- Formato do projeto continua `version: 2`; arquivos da versão 3 abrem iguais (campos novos são
  opcionais).
- Ctrl+Z continua desfazendo tudo o que o usuário faz, incluindo colar, recortar, mover em grupo,
  apagar em grupo e mudar tamanho. Ctrl+Y refaz.
- Copiar/colar entre arquivos diferentes (área de transferência do sistema) fica fora.

## Abordagem

Uma só faz sentido: manter os módulos atuais e mudar onde e como aparecem — o painel "Elemento"
vira modal, o painel lateral passa a ser aberto pelos botões de play/inseto, a paleta vira a barra
da esquerda, os botões de arquivo entram no menu Arquivo. A seleção passa a ser uma lista; os
nós ganham `w`/`h` opcionais. Reescrever a interface com uma biblioteca foi descartado porque
quebraria o "arquivo único, sem dependências".

## Decisões (do professor e minhas)

### Seleção
- Clique num elemento seleciona só ele. **Ctrl+clique** (ou Cmd) adiciona/tira da seleção.
- Arrastar no **fundo vazio** desenha um retângulo de seleção; seleciona os elementos que
  **tocam** o retângulo. Como isso ocupa o arraste do fundo, que antes movia o quadro:
  mover o quadro passa a ser arrastar com **espaço** pressionado ou com o **botão do meio**, como
  no draw.io (escolha do professor); a roda continua dando zoom.
- Arrastar um elemento já selecionado move **todos** os selecionados (um passo de desfazer).
- Delete apaga todos os selecionados e as linhas ligadas a eles (um passo de desfazer, sem
  confirmação, como hoje).
- Uma linha continua selecionável sozinha (clique); clicar numa linha limpa a seleção de nós.
- Esc limpa a seleção.

### Copiar, recortar, colar
- Copiar guarda os nós selecionados e **as linhas entre eles** (linhas para fora ficam de fora),
  numa área de transferência interna da página (vale entre abas da mesma página).
- Recortar = copiar + apagar (um passo de desfazer).
- Colar sempre vai para a **aba ativa**. Cria cópias com ids novos (únicos na aba de destino), deslocadas +24 px (a cada colar seguido, mais 24), já
  selecionadas. Pelo botão direito no fundo, cola com o canto superior esquerdo do grupo no
  ponto clicado.
- Colar uma segunda saída não é bloqueado na colagem: *minha decisão* — o círculo de saída não é
  colado se a aba já tem um (com aviso "Esta aba já tem um círculo de saída; ele não foi
  colado"); as linhas que iam para ele também não. Entrada repetida é colada e o aviso de erro
  normal do validador aparece.
- Atalhos não agem dentro de campos de texto, com janela aberta ou durante a execução.

### Menu do botão direito
- Num elemento (se não estava selecionado, passa a ser a seleção): Copiar, Recortar, Colar,
  Excluir.
- Numa linha: Trocar true/false (só linhas de losango), Voltar ao automático (só se tiver lado
  ou meio escolhido), Excluir.
- No fundo: Colar (desabilitado sem nada copiado), Selecionar tudo.
- Fecha com Esc, clique fora ou ao escolher. Cada item mostra o atalho ao lado.
- Durante a execução o menu não abre.

### Barra de elementos (esquerda)
- Itens: Entrada, Ação, Condição, Saída (mesmos ícones de hoje). Clicar adiciona como hoje.
- Botão no topo da barra para recolher/abrir («/»); estado lembrado em `localStorage`
  (`diagrama.paletteCollapsed`). Recolhida: largura só do ícone.
- **Descrição ao passar o mouse** (~0,6 s), tooltip próprio à direita do item:
  - Entrada: "Início do fluxo: a bolinha nasce aqui. Só uma por diagrama. Nenhuma linha chega
    nela; sai uma linha."
  - Ação: "Um passo do programa: receber, calcular ou exibir. Pode receber várias linhas; sai
    exatamente uma."
  - Condição: "Faz uma pergunta (ex.: idade >= 18). Pode receber várias linhas; saem duas: true
    e false."
  - Saída: "Fim do fluxo: todos os caminhos terminam aqui. Só uma por diagrama. Recebe linhas;
    nenhuma sai dela."
- Também dentro da barra: Desfazer, Refazer? → *Minha decisão:* não; ficam no cabeçalho.

### Modal do elemento
- Abre ao **clicar sem arrastar** num elemento, no modo editar. Se havia vários selecionados, o
  clique simples deixa só aquele selecionado e abre o modal. Ctrl+clique não abre. Arrastar não
  abre. Durante a execução não abre.
- Conteúdo: o mesmo formulário de hoje (verbo + texto, ou condição; texto explicativo para
  círculos), os problemas daquele elemento, e botões **Excluir elemento** (confirmação de 2
  cliques) e **Fechar**. Esc e clique fora fecham.
- O que é digitado aplica na hora (como hoje) e entra no desfazer agrupado por campo.
- Visual igual ao modal de digitar valor (`.ask-dialog`).
- Para círculos (sem campos), o clique também abre o modal com a explicação e Excluir —
  *minha decisão*, para manter o mesmo gesto.
- O texto "Nenhum elemento selecionado / Lembretes" passa para o tooltip de ajuda do quadro
  (`board-help`), que ganha o lembrete das variáveis.

### Cabeçalho
- Esquerda: botão **Arquivo ▾** (abre ao clicar ou ao passar o mouse; fecha ao sair com o
  mouse, Esc ou clique fora) com Salvar (Ctrl+S), Novo projeto, Abrir projeto, Trazer abas. As
  confirmações de 2 cliques continuam dentro do menu; com uma confirmação pendente o menu não
  fecha ao tirar o mouse (*minha decisão*). Ao lado: **Exportar**.
- Depois: Desfazer, Refazer, "Mostrar setas".
- Direita: botões grandes **▶ Executar** e **🐞 Cenários** (ícones SVG, com nome), e o título
  "Diagrama de atividades" na ponta direita.
- Ctrl+S salva (impede o "salvar página" do navegador).

### Painel de Executar / Cenários
- Fica fechado ao abrir a ferramenta; o quadro ocupa a largura toda.
- Clicar em ▶ abre o painel Executar; clicar de novo fecha. Idem 🐞 para Cenários. Só um
  aberto; o botão do aberto fica destacado.
- **Largura**: puxar a borda esquerda do painel; mínimo 280 px, máximo 640 px (e no máximo 60%
  da janela); lembrada em `localStorage` (`diagrama.panelWidth`). Padrão 340 px.
- Executar um cenário pelo painel Cenários continua abrindo o painel Executar.

### Destaque da saída
- No painel Executar, a **Saída** vai para logo abaixo dos botões Executar/Parar, numa caixa
  escura tipo terminal, fonte monoespaçada 16 px, cada linha com "›".
- Cada nova linha pisca de leve (animação de ~600 ms; respeita `prefers-reduced-motion`).
- Ao terminar com saída, um cartão no canto inferior direito do quadro mostra "Saída do
  programa" e as linhas exibidas (as últimas 5); some ao editar ou ao executar de novo, ou com ×.
- Ordem no painel: valores de entrada (recolhível), botões, velocidade, **saída**, status,
  variáveis.

### Tamanho dos elementos
- Nós ganham `w` e `h` opcionais (números). Sem eles, valem os tamanhos padrão de hoje.
- Elemento selecionado (um só) mostra 4 alças quadradas nos **cantos**; puxar muda o tamanho
  com o **canto oposto parado**. Como `x`/`y` do nó são o centro, o centro se desloca junto.
  Largura e altura arredondadas a múltiplos de 12 (*minha decisão*). Com vários selecionados não
  há alças (*minha decisão*: mudar tamanho em grupo fica fora).
- Mínimo = tamanho padrão do tipo; máximo 480×320. Círculos: w = h (crescem por igual), mín. 36,
  máx. 96. Ao abrir um arquivo, `w`/`h` fora desses limites são ajustados para dentro deles.
- Mover um elemento com tamanho próprio funciona como hoje (centro na grade de 12).
- O texto acompanha: na ação, a linha de código quebra em várias linhas conforme a largura e
  altura (corta com "…" se não couber); na condição, o limite de caracteres cresce com a largura.
- Linhas, portas, `dropSide`, exportação SVG/PNG e as bolinhas da execução usam o tamanho real.
- Mudar o tamanho é um passo de desfazer (gesto).

### true/false
- No menu que pergunta true/false ao ligar um losango, o botão "true" tem borda verde e "false"
  borda vermelha (as mesmas cores dos rótulos).
- O rótulo da linha fica **no meio** do comprimento da linha (`pointAlong(points, 0.5)`).

## O que fica para quem constrói
- Estrutura exata dos módulos novos, nomes de classes CSS, ícones SVG.
- Detalhes de animação.
