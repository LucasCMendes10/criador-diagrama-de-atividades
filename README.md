# Criador de diagrama de atividades

Ferramenta para quem está começando em lógica de programação. O aluno desenha um diagrama de atividades, escreve o que cada passo faz e **vê uma bolinha branca (o dado) percorrer o fluxo**, passando pelas decisões até uma saída. Erros de lógica (cenário não mapeado, loop infinito, variável inexistente, tipos incompatíveis) aparecem marcados no próprio diagrama.

Tudo roda em **um único arquivo .html**, sem instalação e sem internet.

## Como usar

```bash
npm run build   # gera dist/diagrama-de-atividades.html
```

Abra `dist/diagrama-de-atividades.html` no navegador. Para rodar os testes: `npm test` (Node 22, sem dependências).

## Elementos

| Elemento | Forma | Para que serve |
|---|---|---|
| Entrada | círculo verde | Onde a bolinha nasce. Só um por diagrama. |
| Ação | retângulo | Um passo: `recebe`, `calcula` ou `exibe`. |
| Condição | losango | Uma comparação com saídas `true` e `false`. |
| Saída | círculo vermelho | Encerra o fluxo. Pode ter um nome (usado nos cenários). |

Para ligar, puxe a alça amarela de um elemento até outro, ou clique na alça e depois no outro elemento. A primeira saída de um losango pergunta se é `true` ou `false`; a segunda recebe o rótulo que sobrou.

## A linguagem do aluno

**Ações**

- `recebe idade`: pede um valor e guarda na variável `idade`.
- `calcula media = (nota1 + nota2) / 2`: faz uma conta e guarda o resultado.
- `exibe "Olá, " + nome`: mostra um resultado.

**Condições**

- Comparações: `=` (ou `==`), `!=`, `<`, `>`, `<=`, `>=`.
- Para juntar comparações: `idade < 18 e responsavel >= 1`, `a > 1 ou b > 1`. O `e` vale antes do `ou`; use parênteses para mudar.

**Regras**

- Variáveis sem acento e sem começar com número (`nota_1` sim, `média` e `1nota` não).
- Decimais com ponto: `3.5`. Um valor digitado como `3,5` é recusado com a dica de usar ponto.
- O tipo vem do valor digitado: número ou texto. Comparar texto com número é erro.
- `+` com texto junta os textos; as outras contas só funcionam com números.
- Não existe `contador++`: escreva `calcula contador = contador + 1`.
- A conta segue a ordem da matemática: `nota1 + nota2 / 2` divide só a `nota2`. Para a média, use parênteses.

## Erros que o sistema aponta

Antes de executar (marcados no diagrama): falta entrada ou saída, elemento solto, retângulo sem saída, losango sem saída, caminho que nunca chega numa saída, texto inválido, `recebe` repetido, variável usada antes de ser criada. Avisos não impedem a execução: losango com só uma saída, variável criada só em alguns caminhos, laço que nunca muda a condição.

Durante a execução (a bolinha para no elemento):

- **Cenário não mapeado**: o losango não tem a saída para o resultado.
- **Possível loop infinito**: passou de 500 elementos visitados.
- **Variável não definida**, **tipos incompatíveis** e **divisão por zero**.

## Cenários de teste

Na aba **Cenários**, cada cenário guarda os valores de entrada, a saída esperada (o que cada `exibe` deve mostrar, na ordem; obrigatória) e, se quiser, em qual saída o fluxo deve terminar. O resultado aparece como ✓ passou, ✗ falhou, ∞ loop infinito ou ⚠ erro, com a explicação.

## Exportar

- **HTML**: cópia do aplicativo com o diagrama e os cenários. Abre em qualquer navegador, é editável e mantém a animação.
- **PNG** e **PDF** (pela impressão do navegador): imagem estática.
- **JSON**: só os dados do diagrama, para importar depois.

O editor também salva sozinho no navegador enquanto você trabalha.

## Formato do diagrama (versão 1)

Base para o plugin que vai gerar diagramas a partir de uma regra de negócio.

```json
{
  "version": 1,
  "id": "qualquer-id",
  "nodes": [
    { "id": "n1", "type": "start", "x": 360, "y": 96 },
    { "id": "n2", "type": "action", "x": 360, "y": 204, "verb": "recebe", "text": "idade" },
    { "id": "n3", "type": "decision", "x": 360, "y": 324, "condition": "idade < 18" },
    { "id": "n4", "type": "action", "x": 192, "y": 444, "verb": "exibe", "text": "\"menor\"" },
    { "id": "n5", "type": "end", "x": 192, "y": 576, "name": "Menor" }
  ],
  "edges": [
    { "id": "e1", "from": "n1", "to": "n2" },
    { "id": "e2", "from": "n2", "to": "n3" },
    { "id": "e3", "from": "n3", "to": "n4", "label": "true" },
    { "id": "e4", "from": "n4", "to": "n5" }
  ],
  "scenarios": [
    { "id": "s1", "name": "Menor de idade", "inputs": { "idade": "15" },
      "expectedOutputs": ["menor"], "expectedEnd": "Menor", "hideExpected": false }
  ],
  "settings": { "showArrows": false, "useForm": true, "stepLimit": 500 }
}
```

`x` e `y` são o centro de cada elemento. Para embutir num HTML, substitua o conteúdo de `<script id="diagram-data" type="application/json">` pelo JSON, trocando `<` por `\u003c`.

## Estrutura do código

- `src/lang/`: análise e avaliação da linguagem do aluno.
- `src/model/`: o diagrama e as regras de ligação.
- `src/engine/`: validação, interpretador passo a passo e cenários.
- `src/ui/`: quadro SVG, painéis, animação e exportação.
- `build.mjs`: junta tudo em `dist/diagrama-de-atividades.html`.
