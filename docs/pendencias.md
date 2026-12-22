# Pendências

Melhorias que ficaram para depois da v1. A maioria saiu da revisão final da v1 (dezembro de 2026); as últimas são pontos em aberto do design. Atualizado nas versões 2 e 3.

## Validação e erros

- [ ] **`calcular c = c + 1` usado pela primeira vez dentro de um laço** gera só aviso (`MAYBE_UNDEFINED`), porque a volta do laço conta como "pode ter sido criada". A execução pega o erro, mas poderia ser erro já na validação (`src/engine/validator.js`, análise de variáveis).
- [ ] **Erro em cascata de "caminho sem fim"**: uma linha faltando marca de vermelho todos os elementos anteriores com `NO_PATH_TO_END`. Para iniciantes, seria melhor marcar só o elemento onde o caminho quebra.
- [ ] **Elementos ligados mas inalcançáveis** (ex.: ação → saída, sem nada vindo da entrada) não recebem aviso. A bolinha nunca passa por eles e o aluno não sabe por quê.
- [ ] **Mensagens para digitação estranha**: `idade>=18e x<1` dá "não pode começar com número: 18e" e `x = 3.` dá "Símbolo não reconhecido: .". Poderiam sugerir "falta espaço" ou "use 3.0".

## Execução e entrada de valores

- [ ] **Resposta vazia** na caixa de pergunta é aceita como texto `""` (ex.: `idade + 1` vira `"1"`). Pedir confirmação ou avisar.
- [ ] **Entrada vazia num cenário** conta como "valor faltando", então não dá para testar uma resposta vazia de propósito.
- [ ] **Ordem dos textos** usa `localeCompare('pt-BR')`, que é diferente da ordem do código (`"B" < "a"` dá falso aqui). Decidir qual ensinar.

## Interface

- [ ] **Bloqueio incompleto durante a execução**: os botões Editar/Excluir de cenários continuam funcionando enquanto a bolinha anda. Ao fim de uma execução de cenário, o painel é redesenhado e um formulário de cenário aberto perde o texto digitado (`src/ui/scenarios-panel.js`, `runOne`).

## Exportação e armazenamento

- [ ] **Modelo do HTML exportado** é copiado da página aberta (`outerHTML` no carregamento). Algo que uma extensão do navegador injete na página acaba no arquivo exportado. O risco é baixo.
- [ ] **Autosaves antigos nunca são apagados** do `localStorage` (chaves `diagrama-atividades:*`): cada "Novo projeto" ou projeto aberto cria uma chave nova, e edições feitas menos de 0,5 s antes de trocar de projeto não são salvas.
- [ ] **PNG muito grande**: se o navegador não conseguir gerar a imagem, o aviso sai em inglês.
- [ ] **Fidelidade do PNG/SVG** em outros navegadores ainda não foi testada.

## Build e testes

- [ ] **O teste de build não detecta funções com o mesmo nome** em arquivos diferentes de `src/`. Elas se sobrescreveriam em silêncio no arquivo único. Adicionar um teste que procure nomes de nível superior repetidos.
- [ ] **Animação em laços longos** não foi testada no navegador, só no interpretador.

## Desfazer e linhas editáveis (revisão da v3)

- [ ] **Refazer volta para a aba de onde se desfez**, não para a aba onde a mudança aconteceu.
- [ ] **Resultado de cenário desatualizado** depois de desfazer a edição do cenário (o selo de passou/falhou continua).
- [ ] **Soltar a ponta de uma linha longe do elemento** ainda troca o lado; falta um limite de distância e uma prévia do lado escolhido.
- [ ] **Ajustar o trecho do meio de uma linha automática** fixa os lados dela e pode mudar o lado de outras linhas automáticas do mesmo elemento.
- [ ] **Erros ao salvar no mesmo arquivo**: falha de gravação não descarta o arquivo temporário do Chrome (`.crswap`), e erros da janela de abrir que não são cancelamento aparecem como "não é um projeto".
- [ ] **Linha de volta de um laço** usa o lado direito sem conferir se ele está ocupado.

## Linhas e abas

- [ ] **Seta da linha selecionada** continua cinza enquanto a linha fica amarela.
- [ ] **Salvar no mesmo arquivo no Firefox**: o navegador não oferece o recurso; continua baixando um arquivo novo.

- [ ] **Renomear aba e clicar em outra**: o clique que encerra a renomeação às vezes não chega no botão clicado (a barra é redesenhada no meio do clique).
- [ ] **Exportar parte das abas** deixa ativa a primeira aba exportada, e não a que estava aberta.
- [ ] **Linha em L entrando por cima** de um destino que está ao lado e um pouco mais alto atravessa o destino (só visual).
- [ ] **Limite de 10.000 passos** pode parar laços aninhados grandes e corretos (ex.: 100 × 100), mesmo com cada laço abaixo de 100 voltas.

Da revisão da versão 4:

- [ ] **Esc com menu aberto** (botão direito ou true/false) fecha o menu e também limpa a seleção.
- [ ] **Delete com o menu do botão direito aberto** apaga os elementos, mas o menu continua aberto com opções que já não valem.
- [ ] **Espaço + arrastar começando numa alça** de ligação ou de linha começa uma ligação em vez de mover o quadro.
- [ ] **Ctrl+S segurado** pode abrir mais de uma janela de salvar; também funciona com a janela de exportar aberta.
- [ ] **Trocar de janela no meio de um arraste com espaço**: o quadro continua seguindo o mouse até soltar o botão; se o navegador perder o arraste sem avisar, o desfazer fica travado até o próximo clique.
- [ ] **Depois de mudar o tamanho**, o centro do elemento pode ficar fora da grade de 12 px até o próximo arraste.
- [ ] **Linha selecionada**: a alça do trecho do meio cobre o rótulo true/false enquanto a linha está selecionada.

Da revisão da versão 5:

- [ ] **Regra mexida à mão no arquivo** só é limpa ao ser mostrada; "Salvar" regrava o texto sem limpar (nada executa, mas o arquivo guarda o texto como veio).
- [ ] **Colar um HTML que some inteiro na limpeza** (ex.: só um SVG) não insere nada; deveria colar o texto puro.
- [ ] **Link em Markdown com `*` ou `_` no endereço** fica quebrado.
- [ ] **Trava do modo aluno no editor da regra** não é reaplicada se o projeto for trocado com o foco no editor (nenhum caminho faz isso hoje).
- [ ] **Bloco de código (`<pre>`) com linhas em branco** perde as linhas em branco ao abrir a janela de HTML.

- [ ] **Desvio de obstáculos nas linhas**: hoje as linhas em ângulo reto podem passar por cima de outro elemento se ele estiver no caminho.
- [ ] **Reordenar abas arrastando.**

## Em aberto no design (seção 12 da especificação)

- [ ] Operador de negação (`nao`) nas condições.
- [ ] Booleanos, listas e outros verbos.
- [ ] Fase 2: plugin do Claude que gera o diagrama e os cenários a partir de uma regra de negócio. O formato do projeto (version 2) está descrito no README.
