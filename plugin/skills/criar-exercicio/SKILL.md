---
name: criar-exercicio
description: Cria exercícios de lógica de programação para a ferramenta "Diagrama de atividades" a partir de uma regra de negócio — gera o arquivo .html com o diagrama de atividades de resposta, a regra de negócio (enunciado) e cenários de teste com saídas esperadas, conferidos pelo código da própria ferramenta, e a versão do aluno (modo aluno) quando pedida. Use quando o professor pedir para criar, montar ou gerar um exercício, diagrama de atividades, fluxograma de exercício, cenários de teste ou lista de exercícios a partir de uma regra ou enunciado, ou para acrescentar exercícios num .html da ferramenta.
---

# Criar exercício para o Diagrama de atividades

O professor descreve uma regra de negócio; você entrega o `.html` da ferramenta pronto: diagrama de resposta, regra (o enunciado) e cenários de teste. Tudo o que esta skill usa está na pasta deste `SKILL.md` (no Claude Code, também em `${CLAUDE_PLUGIN_ROOT}/skills/criar-exercicio`):

- `referencias/linguagem.md` — **leia antes de montar o diagrama**: a linguagem do aluno e as armadilhas.
- `referencias/formato.md` — a descrição JSON que você escreve e as opções dos scripts.
- `exemplos/*.json` — exercícios prontos no formato da descrição (use como modelo).
- `scripts/montar.py` — monta o `.html` (Python 3, só biblioteca padrão).
- `scripts/verificar.mjs` — confere o `.html` com o código da ferramenta (Node).

## Passo a passo

1. **Entenda a regra.** Se faltar algo que muda o diagrama (o que é lido, os limites exatos, o texto que deve aparecer), pergunte ao professor antes. Decida você o que for detalhe (nomes das variáveis, ordem dos cenários) e diga no resumo final.
2. **Escreva a descrição** (`referencias/formato.md`) num arquivo temporário `.json`:
   - `regra`: enunciado em HTML simples para iniciantes, em português — o que ler, o que calcular e o que mostrar, com os textos exatos entre aspas (`<code>"maior de idade"</code>`). Não entregue o diagrama no enunciado.
   - `passos` e `ligacoes`: o diagrama de resposta na linguagem do aluno (`referencias/linguagem.md`). Uma entrada, uma saída; todo caminho chega na saída.
   - `cenarios`: cubra **todos os caminhos** e os **valores de limite** (ex.: idade 17, 18 e 19 para "18 anos ou mais"); `saidas` é exatamente o que cada `exibir` mostra, na ordem (veja o formato dos números em `linguagem.md`).
3. **Monte:** `python3 <pasta da skill>/scripts/montar.py descricao.json --saida <pasta>`. Se recusar, corrija a descrição conforme a mensagem e monte de novo. O script nunca grava por cima de um arquivo existente (cria `nome (2).html`); ao montar de novo depois de corrigir, use `--sobrescrever` para substituir o arquivo que **você** acabou de gerar.
4. **Confira** (se houver Node — `node --version`): `node <pasta da skill>/scripts/verificar.mjs <arquivo.html>`.
   - Código 0: sem erros e todos os cenários passaram.
   - Código 1: corrija o diagrama ou o cenário errado (descubra qual está errado pela regra, não ajuste o esperado só para passar) e volte ao passo 3.
   - Corrija também os **avisos** (elemento que a bolinha não alcança, laço que não muda a condição, losango com uma saída, variável talvez não criada), a não ser que o professor tenha pedido um exercício com erro de propósito.
   - **Sem Node** (comum no app do Claude): diga ao professor que não deu para conferir aqui e peça para ele abrir o arquivo, ir em **Cenários** e clicar em **Executar todos**.
5. **Versão do aluno:** se o professor ainda não disse, pergunte se ele quer o arquivo do aluno e, se sim, se o diagrama vai junto (exercício de corrigir ou completar) ou se o aluno começa do zero. Monte com `--aluno` (e `--sem-diagrama` se for do zero). No modo aluno a regra e os cenários ficam só para leitura e as saídas esperadas ficam escondidas até o aluno executar. **Confira só o arquivo do professor**: o do aluno sem diagrama sempre acusa "falta a entrada/saída" — é o esperado, não corrija.
6. **Entregue:** os caminhos dos arquivos e um resumo curto — a regra em uma linha, quantos cenários e o que cobrem, o resultado da conferência (ou que não foi conferido) e as decisões que você tomou.

## Onde gravar

- **Claude Code:** na pasta atual do professor, ou na que ele pedir.
- **App do Claude:** na pasta de saídas do ambiente (a que deixa o arquivo disponível para baixar na conversa) e mostre o arquivo para o professor baixar.

## Outros pedidos

- **Vários exercícios de uma vez:** a descrição pode ter vários; cada um vira uma aba do mesmo arquivo (`exercicios.html`).
- **Acrescentar num arquivo que o professor já tem:** `--adicionar-a arquivo.html` grava um arquivo novo com as abas antigas e as novas (não aceita arquivo em modo aluno; peça o arquivo do professor).
- **Exercício "encontre o erro":** monte o diagrama com o erro pedido e cenários com o resultado **correto**; a conferência vai acusar o problema de propósito — diga isso no resumo.
