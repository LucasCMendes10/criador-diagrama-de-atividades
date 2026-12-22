# Versão 5.1 — erros mais claros, resposta vazia e linhas que desviam

Pequena rodada com os itens marcados como mais prováveis de aparecer em aula (`docs/pendencias.md`).
Comportamentos aprovados pelo professor.

## 1. Erro em cascata de "caminho sem fim"
- Hoje: todo elemento alcançável que não chega na saída recebe `NO_PATH_TO_END` (pinta o caminho
  inteiro de vermelho).
- Agora: marca só **onde o caminho quebra**:
  - beco sem saída (retângulo/losango sem linha de saída) já tem seu próprio erro
    (`ACTION_NO_EXIT`/`DECISION_NO_EXIT`) e não ganha outro;
  - **laço fechado sem nenhuma saída**: marca os losangos desse laço com `NO_PATH_TO_END` e a
    mensagem "Este laço nunca deixa a bolinha chegar na saída"; laço sem losango marca todos os
    elementos dele;
  - os elementos anteriores ficam sem marca.
- Como achar: entre os elementos alcançáveis que não chegam na saída, os "fundos" (componentes
  fortemente conexos de onde não se sai para outro elemento travado).

## 2. Elementos que a bolinha nunca alcança
- Elemento ligado a algo (não `ISOLATED`), mas sem caminho vindo da entrada: **aviso**
  `UNREACHABLE` em cada um, "A bolinha nunca passa por aqui: nenhum caminho da entrada chega neste
  elemento". Só quando existe exatamente uma entrada. Não bloqueia a execução.

## 3. Resposta vazia na janela de valor
- OK com o campo vazio (ou só espaços) mostra "Digite um valor para continuar" e não continua.
- O campo vazio no formulário de valores continua significando "perguntar durante a execução".

## 4. Linhas automáticas desviam de elementos
- Depois de calcular a rota automática, se algum trecho atravessa outro elemento (caixa com folga
  de 8 px; origem e destino não contam), tenta alternativas e fica com a mais curta que não
  atravessa nada:
  - trecho do meio passando antes/depois de cada elemento atravessado;
  - outros lados de saída e chegada (respeitando as regras de hoje: as duas saídas do losango em
    pontas diferentes; não sair por onde algo chega e vice-versa).
- Se nenhuma alternativa servir, mantém a rota de hoje.
- Linhas com trecho do meio escolhido à mão não mudam. Linhas com só os lados escolhidos mantêm os
  lados e podem desviar pelo trecho do meio (decisão da revisão: senão, arrastar uma ponta fazia a
  linha voltar a atravessar o elemento).
- A origem e o destino também contam como obstáculo, sem folga: a linha nasce e chega na borda
  deles, mas nenhuma alternativa pode voltar por dentro deles.

## Abordagem
- Busca simples de alternativas (escolha minha, aprovada): previsível e pequena. Descartada a busca
  completa de caminho (A*/grade), mais cara e com linhas menos previsíveis para iniciantes.
