"""Testes da montagem do exercício (plugin/skills/criar-exercicio/scripts/montar.py)."""
import copy
import json
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
SCRIPTS = ROOT / 'plugin' / 'skills' / 'criar-exercicio' / 'scripts'
sys.path.insert(0, str(SCRIPTS))
import montar  # noqa: E402

MODELO = ROOT / 'dist' / 'diagrama-de-atividades.html'
SIZES = {'start': (36, 36), 'end': (36, 36), 'action': (192, 64), 'decision': (168, 88)}


def votar():
    return {
        'titulo': 'Pode votar?',
        'regra': '<p>Leia a <strong>idade</strong>.</p>',
        'passos': [
            {'id': 'inicio', 'tipo': 'entrada'},
            {'id': 'ler', 'tipo': 'acao', 'verbo': 'receber', 'texto': 'idade'},
            {'id': 'teste', 'tipo': 'condicao', 'condicao': 'idade >= 16'},
            {'id': 'sim', 'tipo': 'acao', 'verbo': 'exibir', 'texto': '"pode votar"'},
            {'id': 'nao', 'tipo': 'acao', 'verbo': 'exibir', 'texto': '"não pode votar"'},
            {'id': 'fim', 'tipo': 'saida'},
        ],
        'ligacoes': [['inicio', 'ler'], ['ler', 'teste'], ['teste', 'sim', 'true'],
                     ['teste', 'nao', 'false'], ['sim', 'fim'], ['nao', 'fim']],
        'cenarios': [{'nome': 'Com 16 anos', 'entradas': {'idade': '16'}, 'saidas': ['pode votar']}],
    }


def contador():
    return {
        'titulo': 'Contador',
        'regra': '<p>Conte de 1 a 3.</p>',
        'passos': [
            {'id': 's', 'tipo': 'entrada'},
            {'id': 'zera', 'tipo': 'acao', 'verbo': 'calcular', 'texto': 'c = 0'},
            {'id': 'teste', 'tipo': 'condicao', 'condicao': 'c < 3'},
            {'id': 'soma', 'tipo': 'acao', 'verbo': 'calcular', 'texto': 'c = c + 1'},
            {'id': 'mostra', 'tipo': 'acao', 'verbo': 'exibir', 'texto': 'c'},
            {'id': 'f', 'tipo': 'saida'},
        ],
        'ligacoes': [['s', 'zera'], ['zera', 'teste'], ['teste', 'soma', 'true'], ['teste', 'f', 'false'],
                     ['soma', 'mostra'], ['mostra', 'teste']],
        'cenarios': [{'nome': 'Conta', 'entradas': {}, 'saidas': ['1', '2', '3']}],
    }


def tabuada_completa():
    return {
        'titulo': 'Tabuada completa',
        'regra': '<p>Tabuadas de 1 a 2.</p>',
        'passos': [
            {'id': 's', 'tipo': 'entrada'},
            {'id': 'a', 'tipo': 'acao', 'verbo': 'calcular', 'texto': 'n = 1'},
            {'id': 'fora', 'tipo': 'condicao', 'condicao': 'n <= 2'},
            {'id': 'b', 'tipo': 'acao', 'verbo': 'calcular', 'texto': 'i = 1'},
            {'id': 'dentro', 'tipo': 'condicao', 'condicao': 'i <= 2'},
            {'id': 'mostra', 'tipo': 'acao', 'verbo': 'exibir', 'texto': 'n * i'},
            {'id': 'inc_i', 'tipo': 'acao', 'verbo': 'calcular', 'texto': 'i = i + 1'},
            {'id': 'inc_n', 'tipo': 'acao', 'verbo': 'calcular', 'texto': 'n = n + 1'},
            {'id': 'f', 'tipo': 'saida'},
        ],
        'ligacoes': [['s', 'a'], ['a', 'fora'], ['fora', 'b', 'true'], ['fora', 'f', 'false'], ['b', 'dentro'],
                     ['dentro', 'mostra', 'true'], ['dentro', 'inc_n', 'false'], ['mostra', 'inc_i'],
                     ['inc_i', 'dentro'], ['inc_n', 'fora']],
        'cenarios': [{'nome': 'Tabuadas', 'entradas': {}, 'saidas': ['1', '2', '2', '4']}],
    }


def boxes(project):
    out = []
    for n in project['tabs'][0]['nodes']:
        w, h = SIZES[n['type']]
        out.append((n['id'], n['x'] - w / 2, n['y'] - h / 2, n['x'] + w / 2, n['y'] + h / 2))
    return out


def overlaps(project):
    bs = boxes(project)
    found = []
    for i, a in enumerate(bs):
        for b in bs[i + 1:]:
            if a[1] < b[3] and b[1] < a[3] and a[2] < b[4] and b[2] < a[4]:
                found.append((a[0], b[0]))
    return found


def node_of(project, step_text):
    for n in project['tabs'][0]['nodes']:
        if n.get('text') == step_text or n.get('condition') == step_text:
            return n
    raise KeyError(step_text)


class ConferirDescricao(unittest.TestCase):
    def erros(self, desc):
        return montar.conferir_descricao(desc)

    def test_descricao_correta_nao_tem_erros(self):
        self.assertEqual(self.erros(votar()), [])
        self.assertEqual(self.erros(contador()), [])
        self.assertEqual(self.erros(tabuada_completa()), [])

    def test_id_repetido(self):
        d = votar()
        d['passos'][4]['id'] = 'sim'
        self.assertTrue(any('sim' in e and 'repetido' in e for e in self.erros(d)))

    def test_ligacao_para_id_inexistente(self):
        d = votar()
        d['ligacoes'].append(['sim', 'fantasma'])
        self.assertTrue(any('fantasma' in e for e in self.erros(d)))

    def test_tipo_ou_verbo_desconhecido(self):
        d = votar()
        d['passos'][1]['verbo'] = 'ler'
        d['passos'][3]['tipo'] = 'quadrado'
        erros = self.erros(d)
        self.assertTrue(any('ler' in e for e in erros))
        self.assertTrue(any('quadrado' in e for e in erros))

    def test_duas_entradas(self):
        d = votar()
        d['passos'].append({'id': 'outra', 'tipo': 'entrada'})
        self.assertTrue(any('entrada' in e for e in self.erros(d)))

    def test_losango_sem_true_e_false(self):
        d = votar()
        d['ligacoes'][3] = ['teste', 'nao']
        self.assertTrue(any('teste' in e and 'false' in e for e in self.erros(d)))

    def test_retangulo_com_duas_saidas(self):
        d = votar()
        d['ligacoes'].append(['ler', 'sim'])
        self.assertTrue(any('ler' in e for e in self.erros(d)))

    def test_cenario_com_entrada_que_nao_e_receber(self):
        d = votar()
        d['cenarios'][0]['entradas']['peso'] = '70'
        self.assertTrue(any('peso' in e for e in self.erros(d)))


class Posicao(unittest.TestCase):
    def test_sem_sobreposicao(self):
        for desc in (votar(), contador(), tabuada_completa()):
            p = montar.montar_projeto([desc])
            self.assertEqual(overlaps(p), [], desc['titulo'])

    def test_true_a_esquerda_e_false_a_direita(self):
        p = montar.montar_projeto([votar()])
        teste = node_of(p, 'idade >= 16')
        sim = node_of(p, '"pode votar"')
        nao = node_of(p, '"não pode votar"')
        self.assertLess(sim['x'], teste['x'])
        self.assertGreater(nao['x'], teste['x'])
        self.assertGreater(sim['y'], teste['y'])

    def test_cabeca_de_laco_corpo_abaixo_e_saida_a_direita(self):
        p = montar.montar_projeto([contador()])
        teste = node_of(p, 'c < 3')
        soma = node_of(p, 'c = c + 1')
        fim = next(n for n in p['tabs'][0]['nodes'] if n['type'] == 'end')
        self.assertEqual(soma['x'], teste['x'])
        self.assertGreater(soma['y'], teste['y'])
        self.assertEqual(fim['y'], teste['y'])
        self.assertGreater(fim['x'], teste['x'])

    def test_laco_dentro_de_laco(self):
        p = montar.montar_projeto([tabuada_completa()])
        dentro = node_of(p, 'i <= 2')
        inc_n = node_of(p, 'n = n + 1')
        fora = node_of(p, 'n <= 2')
        fim = next(n for n in p['tabs'][0]['nodes'] if n['type'] == 'end')
        # Saída do laço de dentro: à direita, na mesma linha do losango de dentro.
        self.assertEqual(inc_n['y'], dentro['y'])
        self.assertGreater(inc_n['x'], dentro['x'])
        # Saída do laço de fora: à direita de tudo o que está no laço, na linha do losango de fora.
        self.assertEqual(fim['y'], fora['y'])
        self.assertGreater(fim['x'], inc_n['x'])

    def test_desce_pelos_caminhos(self):
        p = montar.montar_projeto([votar()])
        ys = [n['y'] for n in p['tabs'][0]['nodes']]
        self.assertEqual(ys[0], min(ys))
        self.assertEqual(ys[-1], max(ys))


class Projeto(unittest.TestCase):
    def test_formato_do_projeto(self):
        p = montar.montar_projeto([votar()])
        self.assertEqual(p['version'], 2)
        self.assertEqual(p['settings'], {'showArrows': True, 'useForm': True, 'studentMode': False})
        tab = p['tabs'][0]
        self.assertEqual(tab['name'], 'Pode votar?')
        self.assertEqual(tab['rule'], '<p>Leia a <strong>idade</strong>.</p>')
        self.assertEqual([n['type'] for n in tab['nodes']], ['start', 'action', 'decision', 'action', 'action', 'end'])
        self.assertEqual(sum(1 for e in tab['edges'] if e.get('label') == 'true'), 1)
        self.assertEqual(tab['scenarios'][0], {'id': 's1', 'name': 'Com 16 anos', 'inputs': {'idade': '16'},
                                               'expectedOutputs': ['pode votar'], 'hideExpected': False})

    def test_varios_exercicios_viram_abas(self):
        p = montar.montar_projeto([votar(), contador()])
        self.assertEqual([t['name'] for t in p['tabs']], ['Pode votar?', 'Contador'])
        self.assertEqual(len({t['id'] for t in p['tabs']}), 2)

    def test_regra_com_script_e_aspas_continua_lendo_igual(self):
        d = votar()
        d['regra'] = '<p>Use "aspas" e </script><script>alert(1)</script> & ç</p>'
        p = montar.montar_projeto([d])
        html = montar.embutir(MODELO.read_text(encoding='utf-8'), p)
        self.assertEqual(html.count('</script>'), MODELO.read_text(encoding='utf-8').count('</script>'))
        self.assertEqual(montar.ler_projeto(html), p)

    def test_aluno_sem_diagrama_tem_regra_e_cenarios(self):
        p = montar.montar_projeto([votar()], aluno=True, sem_diagrama=True)
        tab = p['tabs'][0]
        self.assertTrue(p['settings']['studentMode'])
        self.assertEqual(tab['nodes'], [])
        self.assertEqual(tab['edges'], [])
        self.assertTrue(tab['rule'])
        self.assertTrue(all(s['hideExpected'] for s in tab['scenarios']))

    def test_aluno_com_diagrama(self):
        p = montar.montar_projeto([votar()], aluno=True)
        self.assertTrue(p['settings']['studentMode'])
        self.assertEqual(len(p['tabs'][0]['nodes']), 6)


class LinhaDeComando(unittest.TestCase):
    def rodar(self, *args):
        return subprocess.run([sys.executable, str(SCRIPTS / 'montar.py'), *args, '--modelo', str(MODELO)],
                              capture_output=True, text=True)

    def test_grava_professor_e_aluno(self):
        with tempfile.TemporaryDirectory() as tmp:
            desc = Path(tmp) / 'd.json'
            desc.write_text(json.dumps(votar(), ensure_ascii=False), encoding='utf-8')
            r = self.rodar(str(desc), '--saida', tmp)
            self.assertEqual(r.returncode, 0, r.stderr)
            self.assertTrue((Path(tmp) / 'Pode votar-.html').exists())
            r = self.rodar(str(desc), '--saida', tmp, '--aluno', '--sem-diagrama')
            self.assertEqual(r.returncode, 0, r.stderr)
            aluno = montar.ler_projeto((Path(tmp) / 'Pode votar- (aluno).html').read_text(encoding='utf-8'))
            self.assertTrue(aluno['settings']['studentMode'])

    def test_nao_sobrescreve_arquivo_existente(self):
        with tempfile.TemporaryDirectory() as tmp:
            desc = Path(tmp) / 'd.json'
            desc.write_text(json.dumps(votar(), ensure_ascii=False), encoding='utf-8')
            self.rodar(str(desc), '--saida', tmp)
            (Path(tmp) / 'Pode votar-.html').write_text('editado pelo professor', encoding='utf-8')
            r = self.rodar(str(desc), '--saida', tmp)
            self.assertEqual(r.returncode, 0, r.stderr)
            self.assertEqual((Path(tmp) / 'Pode votar-.html').read_text(encoding='utf-8'), 'editado pelo professor')
            self.assertTrue((Path(tmp) / 'Pode votar- (2).html').exists())
            self.assertIn('Pode votar- (2).html', r.stdout)
            r = self.rodar(str(desc), '--saida', tmp, '--sobrescrever')
            self.assertNotEqual((Path(tmp) / 'Pode votar-.html').read_text(encoding='utf-8'), 'editado pelo professor')

    def test_descricao_com_erro_sai_com_1(self):
        with tempfile.TemporaryDirectory() as tmp:
            d = votar()
            d['ligacoes'].append(['sim', 'fantasma'])
            desc = Path(tmp) / 'd.json'
            desc.write_text(json.dumps(d), encoding='utf-8')
            r = self.rodar(str(desc), '--saida', tmp)
            self.assertEqual(r.returncode, 1)
            self.assertIn('fantasma', r.stdout + r.stderr)

    def test_adicionar_mantem_as_abas_e_renomeia_repetidas(self):
        with tempfile.TemporaryDirectory() as tmp:
            desc = Path(tmp) / 'd.json'
            desc.write_text(json.dumps(votar(), ensure_ascii=False), encoding='utf-8')
            self.rodar(str(desc), '--saida', tmp, '--nome', 'lista.html')
            r = self.rodar(str(desc), '--saida', tmp, '--adicionar-a', str(Path(tmp) / 'lista.html'), '--nome', 'lista2.html')
            self.assertEqual(r.returncode, 0, r.stderr)
            p = montar.ler_projeto((Path(tmp) / 'lista2.html').read_text(encoding='utf-8'))
            self.assertEqual([t['name'] for t in p['tabs']], ['Pode votar?', 'Pode votar? (2)'])
            self.assertEqual(len({t['id'] for t in p['tabs']}), 2)

    def test_adicionar_recusa_arquivo_em_modo_aluno(self):
        with tempfile.TemporaryDirectory() as tmp:
            desc = Path(tmp) / 'd.json'
            desc.write_text(json.dumps(votar(), ensure_ascii=False), encoding='utf-8')
            self.rodar(str(desc), '--saida', tmp, '--aluno', '--nome', 'aluno.html')
            r = self.rodar(str(desc), '--saida', tmp, '--adicionar-a', str(Path(tmp) / 'aluno.html'))
            self.assertEqual(r.returncode, 1)
            self.assertIn('modo aluno', r.stdout + r.stderr)


if __name__ == '__main__':
    unittest.main()
