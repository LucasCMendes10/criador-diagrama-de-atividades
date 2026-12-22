# A linguagem do aluno (o que a ferramenta entende)

O diagrama usa só estes elementos. Qualquer coisa fora disto a ferramenta recusa.

## Elementos
| Tipo na descrição | Na ferramenta | Regras |
|---|---|---|
| `entrada` | círculo verde | Exatamente uma. Nenhuma linha chega nela; sai uma linha. |
| `acao` | retângulo | Um verbo + texto. Sai **exatamente uma** linha; podem chegar várias. |
| `condicao` | losango | Uma condição. Saem **duas** linhas: `true` e `false`. |
| `saida` | círculo vermelho | Exatamente uma. Todos os caminhos terminam nela. |

## Verbos das ações (sempre no infinitivo)
- `receber` + **nome de variável**: pede um valor ao aluno e guarda. Ex.: `idade`. Cada variável só pode ser recebida em **um** retângulo; para 3 notas, 3 variáveis (`nota1`, `nota2`, `nota3`).
- `calcular` + `variavel = conta`: guarda o resultado. Ex.: `media = (nota1 + nota2) / 2`, `c = c + 1`. Sempre com `nome =` na frente (sem isso é erro: "resultado não guardado").
- `exibir` + valor: mostra um resultado. Ex.: `"Olá, " + nome`, `media`, `"Total: " + total`.

## Valores e contas
- Números com **ponto** para decimais: `3.5` (vírgula é erro, também nos valores dos cenários).
- Texto entre aspas duplas ou simples: `"aprovado"`.
- Operadores: `+ - * / %` e parênteses; `-x` vale.
- **Ordem da matemática:** `n1 + n2 / 2` divide só `n2`. Para média, `(n1 + n2) / 2`.
- `+` com texto **junta** (`"Nota: " + 7` → `Nota: 7`); `- * / %` só com números (texto com número é erro).
- **Armadilha:** a conta vai da esquerda para a direita, então `"Soma: " + a + b` com a=2, b=3 mostra `Soma: 23` (junta o texto com 2 e depois com 3). Use `"Soma: " + (a + b)` → `Soma: 5`.
- Um texto não pode conter a própria aspa (não há escape): use a outra aspa (`'Ele disse "oi"'`).
- Divisão por zero é erro na execução.
- Não existe: `++`, `+=`, `nao`/`not`, booleanos, listas, funções, outros verbos.

## Condições (só nos losangos)
- Comparações: `=` (ou `==`), `!=`, `<`, `>`, `<=`, `>=`.
- Juntar: `e`, `ou` (o `e` vale antes do `ou`; use parênteses). Ex.: `idade >= 16 e idade < 70`.
- Comparar texto com número é erro. Texto com texto: `=` e `!=` comparam exatamente (maiúsculas contam: `"Sim" = "sim"` é false); `<` e `>` usam a ordem do português.

## Nomes de variáveis
- Só letras **sem acento**, números e `_`; não começa com número. `nota_1` sim; `média`, `1nota` não.
- `e` e `ou` são reservadas.
- Uma variável só pode ser usada depois de criada (por `receber` ou `calcular`) **em todos os caminhos** até ali.

## Valores digitados (entradas dos cenários)
- O tipo vem do valor: `"18"` vira número, `"Ana"` vira texto. Sempre escreva as entradas como texto JSON (`"18"`).
- Decimal com ponto (`"7.5"`).
- Toda variável recebida precisa de valor no cenário: entrada vazia conta como valor faltando ("O cenário não tem valor para …").

## O que `exibir` mostra (saídas esperadas dos cenários)
- Texto sem as aspas: `exibir "maior de idade"` → `maior de idade`.
- Números com **até 10 casas decimais, sem zeros à direita**: `8` (não `8.0`), `6.8333333333` (10 casas, arredondado), `2.5`.
- Texto + número usa o mesmo formato: `"Média " + 7.5` → `Média 7.5`.
- Cada `exibir` executado é uma saída, na ordem; um `exibir` dentro de laço gera várias.

## Laços
- Um laço é uma condição com um caminho que volta para ela. Ex. (contar de 1 a 10): `c = 0` → losango `c < 10` → true: `c = c + 1` → `exibir c` → volta ao losango; false → saída.
- Algo dentro do laço precisa mudar as variáveis da condição (senão: aviso e laço infinito).
- Mais de 100 voltas num laço é tratado como laço infinito, e uma execução para depois de 10.000 passos no total — planeje cenários com menos de 100 voltas por laço.
- O laço também pode começar num retângulo ("repita até"): ação(ões) → losango que volta para a primeira ação ou sai.
- Laço dentro de laço funciona (a contagem de voltas recomeça a cada entrada no laço de dentro).

## O que a conferência aponta
- **Erros** (impedem executar): texto inválido, variável usada antes de criada, `receber` repetido, retângulo/losango sem saída, laço que nunca chega na saída, elemento solto, mais de uma entrada/saída.
- **Avisos**: losango com só uma saída, variável criada só em alguns caminhos, laço que não muda a condição, elemento que a bolinha nunca alcança.
- **Na execução**: cenário não mapeado, laço infinito (100 voltas), variável não definida, tipos incompatíveis, divisão por zero.
