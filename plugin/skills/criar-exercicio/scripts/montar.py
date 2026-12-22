#!/usr/bin/env python3
"""Monta exercícios da ferramenta "Diagrama de atividades" a partir de uma descrição em JSON.

Uso:
  python3 montar.py DESCRICAO.json [--saida PASTA] [--nome ARQUIVO.html]
                    [--aluno [--sem-diagrama]] [--adicionar-a EXISTENTE.html] [--modelo FERRAMENTA.html]

A descrição é um exercício, uma lista de exercícios ou {"exercicios": [...]}, cada um com
titulo, regra (HTML), passos, ligacoes e cenarios (ver referencias/formato.md).
O script confere a descrição, posiciona os elementos sozinho e grava o .html pronto.
Só usa a biblioteca padrão do Python.
"""
import argparse
import json
import re
import sys
import uuid
from pathlib import Path

PASTA_SKILL = Path(__file__).resolve().parent.parent
MODELO_PADRAO = PASTA_SKILL / 'modelo' / 'ferramenta.html'

TIPOS = {'entrada': 'start', 'acao': 'action', 'condicao': 'decision', 'saida': 'end'}
VERBOS = ('receber', 'calcular', 'exibir')
DADOS = re.compile(r'(<script id="diagram-data" type="application/json">)([\s\S]*?)(</script>)')

COLUNA = 240
LINHA = 120
X0, Y0, X_MIN = 360, 60, 180  # X_MIN deixa espaço para o contorno dos laços à esquerda


class ErroDescricao(Exception):
    pass


# ---------------------------------------------------------------- conferência da descrição

def _exercicios(desc):
    if isinstance(desc, dict) and 'exercicios' in desc:
        desc = desc['exercicios']
    if isinstance(desc, dict):
        desc = [desc]
    if not isinstance(desc, list) or not desc:
        raise ErroDescricao('A descrição deve ser um exercício, uma lista de exercícios ou {"exercicios": [...]}')
    return desc


def conferir_descricao(ex):
    """Erros de um exercício (lista vazia = tudo certo)."""
    erros = []
    if not isinstance(ex, dict):
        return ['Cada exercício deve ser um objeto JSON']
    if not str(ex.get('titulo', '')).strip():
        erros.append('Falta o "titulo" do exercício')
    if not isinstance(ex.get('regra', ''), str):
        erros.append('"regra" deve ser um texto (HTML)')
    passos = ex.get('passos')
    ligacoes = ex.get('ligacoes')
    if not isinstance(passos, list) or not passos:
        return erros + ['Falta a lista "passos"']
    if not isinstance(ligacoes, list):
        return erros + ['Falta a lista "ligacoes"']

    por_id = {}
    for i, p in enumerate(passos):
        pid = p.get('id') if isinstance(p, dict) else None
        if not isinstance(pid, str) or not pid.strip():
            erros.append(f'O passo {i + 1} não tem "id"')
            continue
        if pid in por_id:
            erros.append(f'O id "{pid}" está repetido nos passos')
            continue
        por_id[pid] = p
        tipo = p.get('tipo')
        if tipo not in TIPOS:
            erros.append(f'Passo "{pid}": tipo "{tipo}" desconhecido (use entrada, acao, condicao ou saida)')
        elif tipo == 'acao':
            if p.get('verbo') not in VERBOS:
                erros.append(f'Passo "{pid}": verbo "{p.get("verbo")}" desconhecido (use receber, calcular ou exibir)')
            if not str(p.get('texto', '')).strip():
                erros.append(f'Passo "{pid}": falta o "texto" da ação')
        elif tipo == 'condicao' and not str(p.get('condicao', '')).strip():
            erros.append(f'Passo "{pid}": falta a "condicao"')

    for tipo, nome in (('entrada', 'entrada'), ('saida', 'saída')):
        qtd = sum(1 for p in por_id.values() if p.get('tipo') == tipo)
        if qtd != 1:
            erros.append(f'O diagrama precisa de exatamente uma {nome} (tem {qtd})')

    saidas = {pid: [] for pid in por_id}
    chegadas = {pid: [] for pid in por_id}
    for lig in ligacoes:
        if not isinstance(lig, list) or len(lig) not in (2, 3):
            erros.append(f'Ligação inválida: {json.dumps(lig, ensure_ascii=False)} (use ["de", "para"] ou ["de", "para", "true"])')
            continue
        de, para = lig[0], lig[1]
        rotulo = lig[2] if len(lig) == 3 else None
        faltando = [x for x in (de, para) if x not in por_id]
        if faltando:
            erros.append(f'Ligação {de} → {para}: o passo "{faltando[0]}" não existe')
            continue
        if de == para:
            erros.append(f'Ligação {de} → {para}: um passo não pode ligar nele mesmo')
            continue
        tipo_de = por_id[de].get('tipo')
        if tipo_de == 'condicao':
            if rotulo not in ('true', 'false'):
                erros.append(f'Ligação {de} → {para}: saída de condição precisa do rótulo "true" ou "false"')
        elif rotulo is not None:
            erros.append(f'Ligação {de} → {para}: só saídas de condição têm rótulo')
        saidas[de].append((para, rotulo))
        chegadas[para].append(de)

    for pid, p in por_id.items():
        tipo = p.get('tipo')
        n = len(saidas[pid])
        if tipo == 'saida' and n:
            erros.append(f'Passo "{pid}": nenhuma linha pode sair da saída')
        if tipo == 'entrada' and chegadas[pid]:
            erros.append(f'Passo "{pid}": nenhuma linha pode chegar na entrada')
        if tipo in ('acao', 'entrada') and n != 1:
            erros.append(f'Passo "{pid}": precisa de exatamente uma linha de saída (tem {n})')
        if tipo == 'condicao':
            rotulos = sorted(str(r) for _, r in saidas[pid])
            if rotulos != ['false', 'true']:
                erros.append(f'Passo "{pid}": a condição precisa de uma saída "true" e uma "false" (tem {rotulos or "nenhuma"})')

    variaveis = {str(p.get('texto', '')).strip() for p in por_id.values()
                 if p.get('tipo') == 'acao' and p.get('verbo') == 'receber'}
    cenarios = ex.get('cenarios', [])
    if not isinstance(cenarios, list):
        erros.append('"cenarios" deve ser uma lista')
        cenarios = []
    for i, c in enumerate(cenarios):
        nome = c.get('nome') if isinstance(c, dict) else None
        rotulo = f'Cenário "{nome}"' if nome else f'Cenário {i + 1}'
        if not isinstance(c, dict) or not str(nome or '').strip():
            erros.append(f'{rotulo}: falta o "nome"')
            continue
        entradas = c.get('entradas', {})
        if not isinstance(entradas, dict):
            erros.append(f'{rotulo}: "entradas" deve ser um objeto {{"variavel": "valor"}}')
        else:
            for var in entradas:
                if var not in variaveis:
                    erros.append(f'{rotulo}: a entrada "{var}" não é recebida por nenhum passo receber')
        if not isinstance(c.get('saidas'), list):
            erros.append(f'{rotulo}: falta a lista "saidas" (o que cada exibir deve mostrar, na ordem)')
    return erros


# ---------------------------------------------------------------- posição automática

def posicionar(passos, ligacoes):
    """{id do passo: (x, y)} — de cima para baixo, true à esquerda, false à direita;
    cabeça de laço com o corpo abaixo e a saída à direita na mesma linha."""
    ids = [p['id'] for p in passos]
    tipo = {p['id']: p['tipo'] for p in passos}
    saidas = {i: [] for i in ids}
    for lig in ligacoes:
        saidas[lig[0]].append((lig[1], lig[2] if len(lig) == 3 else None))
    inicio = next(i for i in ids if tipo[i] == 'entrada')

    # Linhas de volta: ligações para um passo ainda na pilha da busca em profundidade.
    voltas = set()
    estado = {}

    def visitar(u):
        estado[u] = 1
        for v, _ in saidas[u]:
            if estado.get(v) == 1:
                voltas.add((u, v))
            elif v not in estado:
                visitar(v)
        estado[u] = 2

    sys.setrecursionlimit(max(1000, len(ids) * 4))
    visitar(inicio)
    for i in ids:
        if i not in estado:
            visitar(i)

    chegam_todas = {i: [] for i in ids}
    for i in ids:
        for v, _ in saidas[i]:
            chegam_todas[v].append(i)

    # Laço de cada volta u → cabeça: os passos que chegam em u sem passar pela cabeça.
    def laco(u, cabeca):
        membros, pilha = {cabeca}, [u]
        while pilha:
            w = pilha.pop()
            if w in membros:
                continue
            membros.add(w)
            pilha.extend(chegam_todas[w])
        return membros

    # Cabeça de laço: condição que recebe uma volta; o ramo dentro do laço é o corpo,
    # o outro é a saída do laço.
    cabecas = {}  # cabeça → (corpo, membros do laço)
    for (u, v) in sorted(voltas):
        if tipo[v] != 'condicao':
            continue
        membros = laco(u, v) | (cabecas[v][1] if v in cabecas else set())
        dentro = [w for w, _ in saidas[v] if w in membros and w != v]
        if len(dentro) == 1 and len(saidas[v]) == 2:
            cabecas[v] = (dentro[0], membros)

    frente = {i: [(v, r) for v, r in saidas[i] if (i, v) not in voltas] for i in ids}
    chegam = {i: [] for i in ids}
    for i in ids:
        for v, _ in frente[i]:
            chegam[v].append(i)

    # Ordem topológica (sem as voltas).
    graus = {i: len(chegam[i]) for i in ids}
    fila = [i for i in ids if graus[i] == 0]
    ordem = []
    while fila:
        u = fila.pop(0)
        ordem.append(u)
        for v, _ in frente[u]:
            graus[v] -= 1
            if graus[v] == 0:
                fila.append(v)

    def distribuir(largura_laco):
        """Linhas e colunas; largura_laco[cabeça] = coluna mais à direita dentro do laço."""
        linha, coluna, desejos = {}, {}, {i: [] for i in ids}
        for u in ordem:
            # Na ordem topológica, todos os que chegam em u já foram vistos: a coluna é a média.
            linha.setdefault(u, 0)
            coluna[u] = round(sum(desejos[u]) / len(desejos[u])) if desejos[u] else 0
            for v, rotulo in frente[u]:
                if u in cabecas:
                    if v == cabecas[u][0]:
                        passo, col = 1, coluna[u]
                    else:  # saída do laço: à direita de tudo o que está dentro dele
                        passo, col = 0, max(coluna[u], largura_laco.get(u, coluna[u])) + 1
                elif tipo[u] == 'condicao':
                    passo, col = 1, coluna[u] + (-1 if rotulo == 'true' else 1)
                else:
                    passo, col = 1, coluna[u]
                desejos[v].append(col)
                linha[v] = max(linha.get(v, 0), linha[u] + passo)
        return linha, coluna

    # Duas passadas: a primeira descobre até onde cada laço vai; a segunda põe a saída depois dele.
    linha, coluna = distribuir({})
    largura = {c: max(coluna[m] for m in membros if m in coluna) for c, (_, membros) in cabecas.items()}
    linha, coluna = distribuir(largura)

    # Elementos na mesma linha não se sobrepõem: empurra para a direita.
    por_linha = {}
    for i in ordem:
        por_linha.setdefault(linha[i], []).append(i)
    for membros in por_linha.values():
        membros.sort(key=lambda i: coluna[i])
        for a, b in zip(membros, membros[1:]):
            if coluna[b] <= coluna[a]:
                coluna[b] = coluna[a] + 1

    menor = min(coluna.values())
    deslocamento = max(0, X_MIN - (X0 + COLUNA * menor))
    return {i: (X0 + COLUNA * coluna[i] + deslocamento, Y0 + LINHA * linha[i]) for i in ordem}


# ---------------------------------------------------------------- projeto e HTML

def _aba(ex, numero, aluno, sem_diagrama):
    passos, ligacoes = ex['passos'], ex['ligacoes']
    posicoes = posicionar(passos, ligacoes)
    no_id = {p['id']: f'n{k + 1}' for k, p in enumerate(passos)}
    nos = []
    for p in passos:
        x, y = posicoes[p['id']]
        no = {'id': no_id[p['id']], 'type': TIPOS[p['tipo']], 'x': x, 'y': y}
        if p['tipo'] == 'acao':
            no['verb'] = p['verbo']
            no['text'] = str(p['texto'])
        elif p['tipo'] == 'condicao':
            no['condition'] = str(p['condicao'])
        nos.append(no)
    linhas = []
    for k, lig in enumerate(ligacoes):
        linha = {'id': f'e{k + 1}', 'from': no_id[lig[0]], 'to': no_id[lig[1]]}
        if len(lig) == 3:
            linha['label'] = lig[2]
        linhas.append(linha)
    cenarios = [{
        'id': f's{k + 1}',
        'name': str(c['nome']),
        'inputs': {var: str(val) for var, val in c.get('entradas', {}).items()},
        'expectedOutputs': [str(s) for s in c['saidas']],
        'hideExpected': bool(aluno or c.get('esconder', False)),
    } for k, c in enumerate(ex.get('cenarios', []))]
    return {
        'id': f't{numero}',
        'name': str(ex['titulo']).strip(),
        'rule': ex.get('regra', ''),
        'nodes': [] if sem_diagrama else nos,
        'edges': [] if sem_diagrama else linhas,
        'scenarios': cenarios,
    }


def montar_projeto(exercicios, aluno=False, sem_diagrama=False):
    """Projeto (formato version 2 da ferramenta) com uma aba por exercício."""
    exercicios = _exercicios(exercicios)
    erros = []
    for ex in exercicios:
        titulo = ex.get('titulo', '?') if isinstance(ex, dict) else '?'
        erros += [f'[{titulo}] {e}' for e in conferir_descricao(ex)]
    if erros:
        raise ErroDescricao('\n'.join(erros))
    abas = [_aba(ex, k + 1, aluno, sem_diagrama and aluno) for k, ex in enumerate(exercicios)]
    nomes = set()
    for aba in abas:
        aba['name'] = _nome_livre(aba['name'], nomes)
        nomes.add(aba['name'])
    return {
        'version': 2,
        'id': uuid.uuid4().hex,
        'settings': {'showArrows': True, 'useForm': True, 'studentMode': bool(aluno)},
        'activeTabId': abas[0]['id'],
        'tabs': abas,
    }


def _nome_livre(nome, usados):
    if nome not in usados:
        return nome
    n = 2
    while f'{nome} ({n})' in usados:
        n += 1
    return f'{nome} ({n})'


def acrescentar(existente, novo):
    """Junta as abas de `novo` no projeto `existente` (ids e nomes sem repetição)."""
    if existente.get('settings', {}).get('studentMode'):
        raise ErroDescricao('Esse arquivo está em modo aluno; não dá para acrescentar exercícios nele. '
                            'Use o arquivo do professor.')
    projeto = json.loads(json.dumps(existente))
    nomes = {t['name'] for t in projeto['tabs']}
    ids = {t['id'] for t in projeto['tabs']}
    n = 1
    for aba in novo['tabs']:
        aba = json.loads(json.dumps(aba))
        while f't{n}' in ids:
            n += 1
        aba['id'] = f't{n}'
        ids.add(aba['id'])
        aba['name'] = _nome_livre(aba['name'], nomes)
        nomes.add(aba['name'])
        projeto['tabs'].append(aba)
    return projeto


def embutir(modelo_html, projeto):
    """HTML da ferramenta com o projeto embutido (igual ao "Salvar" da ferramenta)."""
    seguro = json.dumps(projeto, ensure_ascii=False).replace('<', '\\u003c')
    html, trocas = DADOS.subn(lambda m: m.group(1) + seguro + m.group(3), modelo_html, count=1)
    if not trocas:
        raise ErroDescricao('O modelo não é o HTML da ferramenta (falta o bloco diagram-data)')
    return html


def ler_projeto(html):
    m = DADOS.search(html)
    if not m or m.group(2).strip() == 'null':
        raise ErroDescricao('Este arquivo não é um projeto desta ferramenta')
    return json.loads(m.group(2))


def nome_de_arquivo(nome):
    limpo = re.sub(r'[/\\:*?"<>|]', '-', str(nome)).strip()
    return limpo or 'exercicio'


# ---------------------------------------------------------------- linha de comando

def main(argv=None):
    ap = argparse.ArgumentParser(description='Monta o .html de exercícios da ferramenta Diagrama de atividades.')
    ap.add_argument('descricao', help='arquivo JSON com a descrição do(s) exercício(s)')
    ap.add_argument('--saida', default='.', help='pasta onde gravar (padrão: a atual)')
    ap.add_argument('--nome', help='nome do arquivo .html gerado')
    ap.add_argument('--aluno', action='store_true', help='versão do aluno (modo aluno, saídas esperadas escondidas)')
    ap.add_argument('--sem-diagrama', action='store_true', help='com --aluno: o aluno começa sem diagrama')
    ap.add_argument('--adicionar-a', help='acrescenta os exercícios como abas novas neste .html (grava um arquivo novo)')
    ap.add_argument('--sobrescrever', action='store_true', help='grava por cima de um arquivo com o mesmo nome')
    ap.add_argument('--modelo', default=str(MODELO_PADRAO), help=argparse.SUPPRESS)
    args = ap.parse_args(argv)

    try:
        if args.sem_diagrama and not args.aluno:
            raise ErroDescricao('--sem-diagrama só vale junto com --aluno')
        desc = json.loads(Path(args.descricao).read_text(encoding='utf-8'))
        exercicios = _exercicios(desc)
        projeto = montar_projeto(exercicios, aluno=args.aluno, sem_diagrama=args.sem_diagrama)
        if args.adicionar_a:
            if args.aluno:
                raise ErroDescricao('Para acrescentar, monte a versão do professor (sem --aluno)')
            existente = ler_projeto(Path(args.adicionar_a).read_text(encoding='utf-8'))
            projeto = acrescentar(existente, projeto)
        modelo = Path(args.modelo).read_text(encoding='utf-8')

        if args.nome:
            nome = args.nome if args.nome.endswith('.html') else f'{args.nome}.html'
        elif args.adicionar_a:
            nome = f'{Path(args.adicionar_a).stem} (com novos exercícios).html'
        else:
            base = nome_de_arquivo(exercicios[0]['titulo']) if len(exercicios) == 1 else 'exercicios'
            nome = f'{base} (aluno).html' if args.aluno else f'{base}.html'
        destino = Path(args.saida) / nome
        if not args.sobrescrever:
            # Arquivo com o mesmo nome (talvez editado pelo professor) fica intacto: ganha " (2)".
            n = 2
            while destino.exists():
                destino = Path(args.saida) / f'{Path(nome).stem} ({n}).html'
                n += 1
        destino.parent.mkdir(parents=True, exist_ok=True)
        destino.write_text(embutir(modelo, projeto), encoding='utf-8')
    except ErroDescricao as erro:
        print(f'Não foi possível montar:\n{erro}')
        return 1
    except (OSError, json.JSONDecodeError) as erro:
        print(f'Não foi possível montar: {erro}')
        return 1
    print(destino)
    return 0


if __name__ == '__main__':
    sys.exit(main())
