# Formato da descrição e uso dos scripts

## Descrição (JSON)
Um exercício, uma lista de exercícios ou `{"exercicios": [...]}`. Cada exercício:

```json
{
  "titulo": "Pode votar?",
  "regra": "<p>Leia a <strong>idade</strong> de uma pessoa. Com 16 anos ou mais, mostre <code>\"pode votar\"</code>; senão, <code>\"não pode votar\"</code>.</p>",
  "passos": [
    { "id": "inicio", "tipo": "entrada" },
    { "id": "ler", "tipo": "acao", "verbo": "receber", "texto": "idade" },
    { "id": "teste", "tipo": "condicao", "condicao": "idade >= 16" },
    { "id": "sim", "tipo": "acao", "verbo": "exibir", "texto": "\"pode votar\"" },
    { "id": "nao", "tipo": "acao", "verbo": "exibir", "texto": "\"não pode votar\"" },
    { "id": "fim", "tipo": "saida" }
  ],
  "ligacoes": [["inicio", "ler"], ["ler", "teste"], ["teste", "sim", "true"],
               ["teste", "nao", "false"], ["sim", "fim"], ["nao", "fim"]],
  "cenarios": [
    { "nome": "Com 15 anos", "entradas": { "idade": "15" }, "saidas": ["não pode votar"] },
    { "nome": "Com 16 anos", "entradas": { "idade": "16" }, "saidas": ["pode votar"] },
    { "nome": "Com 40 anos", "entradas": { "idade": "40" }, "saidas": ["pode votar"], "esconder": true }
  ]
}
```

- `titulo`: nome da aba (e do arquivo).
- `regra`: HTML simples (`p`, `strong`, `em`, `code`, `ul/ol/li`, `h3`, `table`…). Scripts e afins são removidos pela ferramenta.
- `passos`: `id` livre e único; `tipo` = `entrada` | `acao` | `condicao` | `saida`; ação com `verbo` (`receber` | `calcular` | `exibir`) e `texto`; condição com `condicao`. Escreva os passos na ordem do fluxo (de cima para baixo).
- `ligacoes`: `[de, para]`, ou `[de, para, "true"|"false"]` para as saídas de condição.
- `cenarios`: `nome`; `entradas` = `{variável recebida: "valor"}` (vazio se não houver `receber`); `saidas` = lista exata do que os `exibir` mostram, na ordem; `esconder` (opcional) = saída esperada escondida até executar, já na versão do professor.
- A posição dos elementos é calculada sozinha (true à esquerda, false à direita, laços com o corpo embaixo e a saída à direita).

### O `montar.py` recusa (com a mensagem do problema)
ids repetidos; ligação para id que não existe; tipo ou verbo desconhecido; ação sem texto, condição vazia; mais ou menos de uma entrada/saída; linha saindo da saída ou chegando na entrada; ação ou entrada sem exatamente uma saída; condição sem uma saída `true` e uma `false`; rótulo em ligação que não sai de condição; cenário sem nome, sem `saidas`, ou com entrada que não é recebida por nenhum `receber`.

O `montar.py` **não** confere a linguagem (contas, nomes, tipos) nem executa os cenários — isso é o `verificar.mjs`.

## `montar.py`
```
python3 scripts/montar.py DESCRICAO.json [--saida PASTA] [--nome ARQUIVO.html]
                          [--aluno [--sem-diagrama]] [--adicionar-a EXISTENTE.html]
```
- Sem opções: versão do professor em `PASTA/<titulo>.html` (vários exercícios: `exercicios.html`).
- `--aluno`: modo aluno (regra e cenários só para leitura; saídas esperadas escondidas); arquivo `<…> (aluno).html`.
- `--sem-diagrama` (com `--aluno`): o aluno começa sem diagrama.
- `--adicionar-a ARQ.html`: grava `ARQ (com novos exercícios).html` com as abas de `ARQ` e as novas (nome repetido ganha " (2)"); recusa arquivo em modo aluno.
- Nunca grava por cima: se o arquivo já existe, cria `nome (2).html`, `nome (3).html`… e imprime o nome usado. `--sobrescrever` grava por cima (use só para o arquivo que você mesmo acabou de gerar).
- Imprime o caminho do arquivo gravado; erro: mensagem e código 1.

## `verificar.mjs`
```
node scripts/verificar.mjs ARQUIVO.html
```
Para cada aba: `erro:` / `aviso:` do diagrama (com `[id: texto]` do elemento) e cada cenário — `✓` passou, `✗` falhou (esperado × saiu), `∞` laço infinito, `⚠` erro na execução. Código 0 = tudo certo; 1 = há erro ou cenário que não passa; 2 = arquivo que não é da ferramenta.

Os ids no relatório são os do arquivo (`n1`, `n2`…, na ordem dos `passos` da descrição): `n3` é o terceiro passo.
