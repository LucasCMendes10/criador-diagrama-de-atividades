# Versão 3: ajustes de uso, linhas editáveis e desfazer — Design

Data: 2026-12-21
Base: v1 (`2026-12-18-diagrama-de-atividades-design.md`) e v2 (`2026-12-21-v2-abas-e-ajustes-design.md`), já implementadas. Este documento descreve só o que muda.

Legenda: **[decisão do usuário]** foi pedido/decidido na conversa; **[minha decisão]** é proposta minha (Claude), corrigível.

## 1. Intenção

Ajustes vindos do primeiro uso real da v2 pelo professor: deixar a execução e os painéis mais legíveis, tornar o SVG fiel à tela, evitar perdas (confirmação de exclusão, salvar no mesmo arquivo, desfazer), dar controle sobre as linhas e fazer o aluno montar o diagrama do zero.

## 2. Mudanças

### 2.1 Pergunta de valor no centro da tela [decisão do usuário]
- A pergunta do `receber` (modo sem formulário) vira uma janela no centro da tela, maior, com fundo escurecido.
- **[minha decisão]** Título "Valor de `nome`", campo grande, botão **OK**; Enter confirma. A mesma recusa de número com vírgula da v1 aparece dentro da janela. Fechar a janela (Esc ou botão Parar) interrompe a execução. O elemento atual continua destacado no quadro atrás da janela.

### 2.2 Valores de entrada recolhíveis [decisão do usuário]
- No painel Executar, os campos de entrada ficam numa seção **"Valores de entrada"** com uma seta para recolher/abrir, para sobrar espaço para Variáveis e Saída.
- **[minha decisão]** Aberta por padrão; o estado (aberta/fechada) vale para o projeto durante a sessão.

### 2.3 SVG fiel à tela [decisão do usuário]
- O SVG exportado deve aparecer igual ao quadro (e ao PNG) em qualquer visualizador, inclusive visualizadores de imagem que não entendem variáveis de CSS.
- **[minha decisão]** As cores, espessuras, fontes e tamanhos são gravados direto em cada forma (atributos `fill`, `stroke`, `stroke-width`, `stroke-dasharray`, `font-family`, `font-size`, `font-weight`, `font-style`), sem `<style>` e sem `var(--…)`. O PNG continua sendo gerado a partir desse mesmo SVG.

### 2.4 Confirmação ao excluir [decisão do usuário]
- Todo botão de excluir pede confirmação.
- **[minha decisão]** Mesmo padrão já usado em "Novo projeto" e nas abas: o primeiro clique troca o texto para "Clique de novo para excluir" por 3 segundos; o segundo exclui. Vale para: excluir cenário, excluir elemento e excluir linha (painel Elemento) e excluir aba (já existe).
- **[minha decisão]** A tecla **Delete** continua apagando o elemento ou linha selecionado sem perguntar (atalho de quem já sabe o que faz, e agora existe Ctrl+Z). **Backspace deixa de apagar**, porque é fácil apertar sem querer.

### 2.5 Salvar no mesmo arquivo [decisão do usuário]
- "Salvar projeto" grava por cima do arquivo que está aberto; só "Exportar → HTML" gera um arquivo novo.
- **[minha decisão]** Como o navegador só deixa gravar num arquivo escolhido numa janela dele (File System Access API, disponível no Chrome e no Edge):
  - **Abrir projeto** usa a janela de abrir do navegador e guarda a permissão de gravar naquele arquivo.
  - **Salvar projeto** grava direto nesse arquivo. Se não houver arquivo escolhido (projeto novo, ou HTML aberto com duplo clique), o primeiro "Salvar" abre a janela "Salvar como" (sugestão `projeto.html`); dali em diante grava sempre nele.
  - Aviso depois de salvar: "Salvo em `nome do arquivo`".
  - **Novo projeto** esquece o arquivo; **Trazer abas** não muda o arquivo atual.
  - Navegadores sem esse recurso (Firefox): "Salvar projeto" continua baixando `projeto.html`, com o aviso "Este navegador não permite gravar no mesmo arquivo; o projeto foi baixado como um arquivo novo".
  - Cancelar a janela do navegador não faz nada.

### 2.6 Exportar: selecionar todas [decisão do usuário]
- A janela Exportar ganha a caixa **"Selecionar todas"** acima das abas: marcar seleciona todas; desmarcar desmarca todas.
- **[minha decisão]** Se só parte das abas estiver marcada, a caixa fica no estado "parcial" (traço).

### 2.7 Diagrama novo começa vazio [decisão do usuário]
- Um diagrama novo não tem círculo verde nem vermelho: o aluno precisa lembrar de colocar.
- **[minha decisão]** Vale para "Novo projeto" e para uma aba nova (+). Duplicar uma aba continua copiando tudo.

### 2.8 Mensagem de problemas [decisão do usuário]
- Diagrama sem problemas: **nenhuma mensagem**.
- Com erro: a mensagem fica no mesmo canto, **maior**.
- **[decisão do usuário]** "Falta o círculo verde de entrada" e "Falta o círculo vermelho de saída" **não aparecem** na mensagem do quadro (o diagrama novo começa vazio para o aluno lembrar sozinho). Eles só aparecem **ao tentar executar**: a execução é bloqueada e o painel Executar mostra a mensagem do que falta (e cenários bloqueados mostram o mesmo). Os outros erros continuam aparecendo normalmente enquanto o aluno desenha.
- **[minha decisão]** Só avisos (sem erros): mesma caixa, em laranja. Tamanho de texto 16 px, com espaçamento maior e um título curto ("2 erros no diagrama") seguido de "Clique nos elementos marcados para ver o que corrigir."

### 2.9 Linhas: pontos escolhidos e trecho do meio ajustável (nível 2) [decisão do usuário]
- **Alças nos quatro lados** de todo elemento (retângulo: meio dos lados; losango: pontas; círculos: pontos cardeais). Puxar de uma alça define o **lado de saída** da linha; soltar perto de um lado do destino define o **lado de chegada** **[minha decisão]**: o lado do destino mais próximo do ponto onde o mouse foi solto.
- **Trocar o ponto de uma linha existente**: com a linha selecionada aparecem marcadores nas duas pontas; arrastar um marcador para outro lado do mesmo elemento muda o lado.
- **Ajustar o trecho do meio**: com a linha selecionada, o trecho do meio (linhas com duas dobras, em "Z" ou em "U") pode ser arrastado; ele anda só na direção perpendicular a ele (um trecho vertical anda para os lados; um horizontal, para cima/baixo). Linhas retas e em "L" não têm trecho do meio.
- **[minha decisão]** No painel Elemento, a linha selecionada mostra o botão **"Voltar ao automático"**, que apaga os lados e o ajuste escolhidos.
- **Linhas automáticas** (sem lado escolhido) passam a evitar, **em qualquer elemento**, que uma linha **entre** por um lado de onde **sai** outra (e vice-versa), quando existe outro lado livre (corrige o caso relatado pelo usuário). **[minha decisão]** Várias linhas **chegando** pelo mesmo lado continuam permitidas (é assim que caminhos se juntam, inclusive a volta de um laço). As duas saídas do losango continuam em pontas diferentes. Sem lado livre, a sobreposição é aceita.
- **[minha decisão]** Arrastar o trecho do meio de uma linha automática **fixa os lados atuais** dela (`fromSide`/`toSide`), para o formato não mudar quando algo se mover. Se depois um elemento for movido, o `mid` guardado é mantido, mas limitado ao intervalo entre as duas pontas da linha; se a linha deixar de ter trecho do meio (virar reta ou "L"), o `mid` é ignorado até voltar a ter.
- **[minha decisão]** Formato: a linha ganha campos opcionais `fromSide`, `toSide` (`'top'|'right'|'bottom'|'left'`) e `mid` (número: coordenada do trecho do meio — `x` se o trecho for vertical, `y` se for horizontal). Sem esses campos, tudo é automático. O formato continua `version: 2` (campos novos opcionais).

### 2.10 Painel sem elemento selecionado [decisão do usuário]
- Fica só "Nenhum elemento selecionado" e a parte **Lembretes**; saem as listas de ações e de condições.

### 2.11 Abas com contorno [decisão do usuário]
- Todas as abas da barra têm contorno (não só a ativa), para se ver onde cada nome termina. A ativa continua destacada.

### 2.12 Desfazer e refazer [decisão do usuário]
- **Ctrl+Z desfaz tudo o que o usuário fizer** no projeto.
- **[minha decisão]**
  - **[decisão do usuário]** Atalhos: **Ctrl+Z desfaz** e **Ctrl+Y refaz** (Cmd+Z e Cmd+Y no Mac). Botões "Desfazer" e "Refazer" na barra superior, desabilitados quando não há o que desfazer/refazer.
  - Cobre: criar, mover e excluir elementos; criar, ajustar e excluir linhas; textos de ações, condições e cenários; criar, editar e excluir cenários; criar, renomear, duplicar e excluir abas; trocar "Mostrar setas" e "Preencher os valores"; Novo projeto, Abrir projeto e Trazer abas.
  - Não entra no histórico: trocar de aba, selecionar, rolar/zoom do quadro, executar, salvar e exportar.
  - Um arraste inteiro (mover elemento, ajustar trecho do meio) é **um** passo. Digitação seguida no mesmo campo é **um** passo (passos com menos de 1 segundo entre teclas se juntam).
  - Dentro de um campo de texto, Ctrl+Z desfaz a digitação do próprio campo (comportamento normal do navegador).
  - Desfazer volta para a aba onde a mudança aconteceu.
  - **Cada passo guarda também qual arquivo estava aberto para "Salvar"** (§2.5). Desfazer um "Abrir projeto" ou "Novo projeto" volta também para o arquivo anterior, para o próximo "Salvar" nunca gravar um projeto por cima do arquivo de outro.
  - Até 100 passos; o histórico vale para a sessão (não é salvo no arquivo). Desabilitado durante a execução.

## 3. Não-objetivos
- Dobras livres nas linhas (nível 3).
- Gravar no mesmo arquivo no Firefox.
- Histórico de desfazer salvo no arquivo.

## 4. Abordagens consideradas
- **Linhas:** (1) só escolher pontos; **(2) pontos + trecho do meio — escolhida pelo usuário**; (3) dobras livres.
- **Salvar:** (a) sempre baixar arquivo novo (como hoje); **(b) File System Access com volta para download onde não existir — escolhida**, única forma de gravar no mesmo arquivo a partir de uma página.
- **Desfazer [minha decisão]:** **(a) guardar uma cópia do projeto antes de cada mudança — escolhida**: projetos de aula são pequenos, e cobre automaticamente tudo o que passa pela loja; (b) registrar cada comando com sua operação inversa — mais econômico em memória, mas exige escrever o inverso de cada ação e é fácil esquecer alguma.

## 5. Fica para quem constrói
- Visual da janela de pergunta, dos marcadores de ponta e do trecho arrastável, no estilo da lousa.
- Distância de "perto de um lado" ao soltar e área de clique dos marcadores.
- Ícones dos botões Desfazer/Refazer.
