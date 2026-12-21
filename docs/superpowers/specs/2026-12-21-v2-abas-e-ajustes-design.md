# Versão 2: abas, linhas em ângulo reto e ajustes — Design

Data: 2026-12-21
Base: `docs/superpowers/specs/2026-12-18-diagrama-de-atividades-design.md` (v1, já implementada). Este documento descreve só o que muda; o resto da v1 continua valendo.

Legenda: **[decisão do usuário]** foi decidido na conversa; **[minha decisão]** é proposta minha (Claude), corrigível.

## 1. Intenção

Ajustes pedidos antes do plugin (fase 2) e de outras melhorias: deixar a linguagem mais próxima de "comandos" (verbos no infinitivo), tornar o diagrama mais limpo e didático (uma única saída, linhas em ângulo reto, setas ligadas), permitir vários diagramas num mesmo projeto (abas, como no draw.io) e simplificar a exportação.

## 2. Mudanças

### 2.1 Verbos no infinitivo [decisão do usuário]
- `recebe` → `receber`, `calcula` → `calcular`, `exibe` → `exibir`. As regras de cada verbo não mudam.
- Os verbos antigos não são mais aceitos. **[decisão do usuário]** Não há conversão da v1: ninguém chegou a usar a v1.

### 2.2 Uma única saída [decisão do usuário]
- Todo diagrama tem **exatamente um** círculo vermelho; todos os caminhos terminam nele.
- Validação: `MULTIPLE_END` (erro, marcado em cada círculo vermelho extra) além do `NO_END` que já existe.
- **[minha decisão]** O botão "Saída" da paleta não cria um segundo círculo: mostra o aviso "Só pode existir um círculo de saída; ligue todos os caminhos a ele". Uma aba nova já nasce com entrada e saída.
- **[minha decisão]** Consequências: o nome do círculo de saída deixa de existir (campo removido do painel); nos cenários, o campo "deve terminar em" (`expectedEnd`) é removido e o cenário confere só a lista de saídas do `exibir`. **[minha decisão]** O erro `MULTIPLE_END` marca todos os círculos vermelhos quando há mais de um.

### 2.3 Linhas em ângulo reto (cotovelos automáticos simples) [decisão do usuário]
- As linhas são desenhadas com trechos horizontais e verticais (uma ou duas dobras de 90°). Diagonais são evitadas, não proibidas.
- Pontos de saída/chegada [decisão do usuário]: retângulo pelo **meio de cada lado**; losango pelas **pontas** (vértices); círculos pelos quatro pontos cardeais **[minha decisão]**.
- **[minha decisão]** Regras de roteamento:
  - Se o destino está mais abaixo/acima do que para o lado (|dy| ≥ |dx|), a linha sai por baixo/cima da origem e entra por cima/baixo do destino; senão, sai e entra pelas laterais.
  - Alinhados no eixo: linha reta. Desalinhados: formato em "Z" (sai, dobra no meio do caminho, dobra de novo e entra).
  - Linha que volta para cima (laço): sai pela lateral **esquerda** da origem, vai até à esquerda dos dois elementos (com folga), sobe e entra pela lateral esquerda do destino (no losango, a ponta esquerda). Se esse ponto de chegada já estiver ocupado por outra linha, usa o lado direito. Motivo: a saída `false` de um losango de laço costuma sair pela ponta direita, e as linhas ficariam sobrepostas.
  - As duas saídas de um losango não usam o mesmo ponto: se as duas cairiam na mesma ponta, a segunda usa uma ponta lateral.
  - Rótulo `true`/`false` fica perto do ponto de saída do losango.
- A bolinha anda pelo mesmo caminho (com as dobras) que a linha desenhada.
- **[decisão do usuário]** As setas vêm **ligadas por padrão**; a opção "Mostrar setas" continua para desligar.
- Sem desvio de obstáculos nesta versão: se o aluno posicionar mal, uma linha pode passar por cima de outro elemento.

### 2.4 Abas de diagramas [decisão do usuário]
- Um **projeto** tem várias abas; cada aba é um diagrama independente.
- **[minha decisão]** Barra de abas embaixo do quadro (como no draw.io), com botão "+" para nova aba. Cada aba: duplo clique renomeia; um menu (⋯) com Renomear, Duplicar e Excluir. Excluir pede confirmação (segundo clique) e não é possível excluir a última aba. Nomes padrão "Diagrama 1", "Diagrama 2"… Duplicar copia também os cenários da aba.
- **[minha decisão]** Cada aba tem seus próprios **cenários de teste**, seus valores do formulário de execução e sua posição de visualização.
- **[minha decisão]** Configurações "Mostrar setas" e "Preencher os valores antes de executar" valem para o projeto inteiro.
- Execução e validação acontecem sempre na aba atual; trocar de aba durante uma execução não é permitido.

### 2.5 Salvar e exportar [decisão do usuário]
- **Salvar projeto**: baixa um HTML com **todas** as abas, editável e com animação.
- **Exportar**: abre uma janela para marcar as abas (a atual já vem marcada) e escolher o formato:
  - **HTML**: projeto só com as abas marcadas, editável e com animação;
  - **SVG** e **PNG**: só o desenho do diagrama, **um arquivo por aba** marcada.
- Saem da v1: exportar PDF, exportar JSON e importar JSON.
- **[decisão do usuário]** Duas ações para trazer arquivos para dentro da ferramenta:
  - **Abrir projeto**: escolhe um `.html` salvo/exportado por esta versão, lê o projeto embutido nele e o abre no lugar do atual (pedindo confirmação, como "Novo projeto").
  - **Trazer abas de outro projeto**: escolhe um `.html` e adiciona as abas dele ao projeto atual (útil para montar uma lista de exercícios). **[minha decisão]** Adiciona todas as abas do arquivo, com ids novos; nomes repetidos ganham sufixo " (2)".
  - **[minha decisão]** Arquivo sem projeto embutido ou de outra versão: aviso "Este arquivo não é um projeto desta ferramenta".
- **[minha decisão]** "Novo diagrama" vira **Novo projeto** (uma aba com entrada e saída).
- **[minha decisão]** Um HTML exportado com só parte das abas ganha um `id` de projeto novo, para o autosave não misturar com o projeto completo.
- **[minha decisão]** Nomes de arquivo: `projeto.html` ao salvar; ao exportar, HTML `projeto.html` (ou nome da aba se só uma) e imagens com o nome da aba (`Diagrama 1.png`). O SVG usa o mesmo visual de lousa do PNG.
- Autosave no navegador continua, agora do projeto inteiro (mesma regra da v1: o autosave só substitui o projeto embutido de origem).

### 2.6 Loop infinito a partir da volta 101 [decisão do usuário]
- Um laço que passa de **100 voltas** é "Possível loop infinito: este laço passou de 100 voltas".
- **[decisão do usuário]** A contagem é **por laço e zera quando o laço termina**: um laço dentro de outro recomeça a contagem a cada volta do laço de fora (tabuada 11×10 roda normalmente).
- **[decisão do usuário]** Trava de segurança: 10.000 elementos visitados na execução inteira também param com "Possível loop infinito" (pega laços que alternam de caminho para sempre).
- **[minha decisão]** Como reconhecer "volta" e "laço": pela estrutura do fluxo a partir da entrada. Uma **linha de volta** é a que leva a um elemento que vem antes no fluxo (todo caminho da entrada até a origem passa por ele — "dominador"). O laço é formado por esse elemento (o "início do laço") e tudo que leva de volta a ele. Cada passagem por uma linha de volta conta uma volta; a contagem das linhas de volta de um laço zera sempre que a bolinha entra no início do laço vindo de fora dele. Fluxos sem essa estrutura (ex.: entrar no meio de um laço por outro caminho) ficam protegidos pela trava de 10.000.
- O limite de 500 passos da v1 deixa de existir; o campo `stepLimit` sai das configurações.

### 2.7 Velocidade da animação [decisão do usuário]
- A barra de velocidade começa **no meio**.

## 3. Formato do projeto (version 2) **[minha decisão]**

```json
{
  "version": 2,
  "id": "…",
  "settings": { "showArrows": true, "useForm": true },
  "activeTabId": "t1",
  "tabs": [
    { "id": "t1", "name": "Diagrama 1", "nodes": [], "edges": [], "scenarios": [] }
  ]
}
```
- Nós e linhas como na v1 (verbos novos; `end` sem `name`). Cenário: `{ id, name, inputs, expectedOutputs, hideExpected }`.
- **[decisão do usuário]** Sem conversão da v1: arquivos e autosaves `version: 1` são ignorados.
- O README e o plugin (fase 2) passam a usar o formato v2.

## 4. Não-objetivos
- Desvio automático de obstáculos e dobras ajustáveis à mão.
- Reordenar abas arrastando.
- Exportar PDF/JSON, importar JSON.
- Converter arquivos da v1.

## 5. Abordagens consideradas (linhas)
1. **Cotovelos automáticos simples — escolhida.** Previsível e leve; diagramas de aula são pequenos.
2. Desvio de obstáculos — mais bonito em diagramas cheios, mas pesado e com rotas que mudam de forma inesperada.
3. Dobras ajustáveis à mão (draw.io) — controle total, muito trabalho e mais coisa para o aluno aprender.

## 6. Fica para quem constrói
- Visual da barra de abas e da janela de exportação, seguindo o estilo da lousa.
- Folgas e distâncias exatas do roteamento.
- Como baixar vários arquivos de uma vez (o navegador pode pedir permissão para downloads múltiplos).
- Valor exato do meio da barra de velocidade.
