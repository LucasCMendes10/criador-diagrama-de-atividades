# Pendências

Melhorias que ficaram para depois da v1. A maioria saiu da revisão final de código (dezembro de 2026); as últimas são pontos em aberto do design.

## Validação e erros

- [ ] **`calcula c = c + 1` usado pela primeira vez dentro de um laço** gera só aviso (`MAYBE_UNDEFINED`), porque a volta do laço conta como "pode ter sido criada". A execução pega o erro, mas poderia ser erro já na validação (`src/engine/validator.js`, análise de variáveis).
- [ ] **Erro em cascata de "caminho sem fim"**: uma linha faltando marca de vermelho todos os elementos anteriores com `NO_PATH_TO_END`. Para iniciantes, seria melhor marcar só o elemento onde o caminho quebra.
- [ ] **Elementos ligados mas inalcançáveis** (ex.: ação → saída, sem nada vindo da entrada) não recebem aviso. A bolinha nunca passa por eles e o aluno não sabe por quê.
- [ ] **Mensagens para digitação estranha**: `idade>=18e x<1` dá "não pode começar com número: 18e" e `x = 3.` dá "Símbolo não reconhecido: .". Poderiam sugerir "falta espaço" ou "use 3.0".

## Execução e entrada de valores

- [ ] **Resposta vazia** na caixa de pergunta é aceita como texto `""` (ex.: `idade + 1` vira `"1"`). Pedir confirmação ou avisar.
- [ ] **Limite de 500 passos não é configurável na tela.** Um laço legítimo de 1 a 200 com 3 ou mais elementos por volta é tratado como "loop infinito". O campo `settings.stepLimit` já existe no JSON.
- [ ] **Entrada vazia num cenário** conta como "valor faltando", então não dá para testar uma resposta vazia de propósito.
- [ ] **Ordem dos textos** usa `localeCompare('pt-BR')`, que é diferente da ordem do código (`"B" < "a"` dá falso aqui). Decidir qual ensinar.

## Interface

- [ ] **Bloqueio incompleto durante a execução**: "Importar JSON" e os botões Editar/Excluir de cenários continuam funcionando enquanto a bolinha anda. Ao fim de uma execução de cenário, o painel é redesenhado e um formulário de cenário aberto perde o texto digitado (`src/ui/scenarios-panel.js`, `runOne`).
- [ ] **Backspace apaga o elemento selecionado sem desfazer.** Acontece sempre que o foco não está num campo de texto, por exemplo logo depois de clicar num botão da paleta. Limitar ao Delete ou ao foco no quadro, ou implementar desfazer/refazer.
- [ ] **"Novo diagrama" dentro de um HTML exportado** salva com um id novo. Ao reabrir o arquivo, aparece de novo o diagrama embutido, e o trabalho novo só aparece abrindo a ferramenta em branco.

## Exportação e armazenamento

- [ ] **Modelo do HTML exportado** é copiado da página aberta (`outerHTML` no carregamento). Algo que uma extensão do navegador injete na página acaba no arquivo exportado. O risco é baixo.
- [ ] **Autosaves antigos nunca são apagados** do `localStorage` (chaves `diagrama-atividades:*`).
- [ ] **Fidelidade do PNG/PDF** em outros navegadores ainda não foi testada.

## Build e testes

- [ ] **O teste de build não detecta funções com o mesmo nome** em arquivos diferentes de `src/`. Elas se sobrescreveriam em silêncio no arquivo único. Adicionar um teste que procure nomes de nível superior repetidos.
- [ ] **Animação em laços longos** não foi testada no navegador, só no interpretador.

## Em aberto no design (seção 12 da especificação)

- [ ] Operador de negação (`nao`) nas condições.
- [ ] Booleanos, listas e outros verbos.
- [ ] Fase 2: plugin do Claude que gera o diagrama e os cenários a partir de uma regra de negócio. O formato JSON está descrito no README.
