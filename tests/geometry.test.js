import { test } from 'node:test';
import assert from 'node:assert/strict';
import { nodeSize, nodePort, routeEdge, computeRoutes, pointAlong, nearestSide, resizeNode } from '../src/ui/geometry.js';
import { clampSize } from '../src/model/diagram.js';
import { nodesInRect } from '../src/ui/selection.js';
import { build, start, end, calcular, exibir, decision } from './helpers.js';

// Tamanhos padrão: ação 192×64, losango 168×88, círculos 36.
const action = (x, y) => ({ type: 'action', x, y });
const xy = (points) => points.map((p) => [p.x, p.y]);

function assertOrthogonal(points) {
  for (const p of points) assert.ok(Number.isFinite(p.x) && Number.isFinite(p.y), 'coordenada finita');
  for (let i = 1; i < points.length; i++) {
    const a = points[i - 1];
    const b = points[i];
    assert.ok(a.x === b.x || a.y === b.y, `trecho ${i} reto: ${JSON.stringify([a, b])}`);
  }
}

test('nodeSize por tipo', () => {
  assert.deepEqual(nodeSize({ type: 'start' }), { w: 36, h: 36 });
  assert.deepEqual(nodeSize({ type: 'end' }), { w: 36, h: 36 });
  assert.deepEqual(nodeSize({ type: 'action' }), { w: 192, h: 64 });
  assert.deepEqual(nodeSize({ type: 'decision' }), { w: 168, h: 88 });
});

test('nodePort: meio dos lados, pontas do losango, pontos cardeais do círculo', () => {
  assert.deepEqual(nodePort(action(0, 0), 'right'), { x: 96, y: 0 });
  assert.deepEqual(nodePort(action(0, 0), 'bottom'), { x: 0, y: 32 });
  assert.deepEqual(nodePort({ type: 'decision', x: 0, y: 0 }, 'left'), { x: -84, y: 0 });
  assert.deepEqual(nodePort({ type: 'start', x: 0, y: 0 }, 'top'), { x: 0, y: -18 });
});

test('destino abaixo e alinhado: reta', () => {
  const r = routeEdge(action(0, 0), action(0, 300));
  assert.equal(r.exitSide, 'bottom');
  assert.equal(r.entrySide, 'top');
  assert.deepEqual(xy(r.points), [[0, 32], [0, 268]]);
});

test('destino abaixo e desalinhado: Z com dobra no meio', () => {
  const r = routeEdge(action(0, 0), action(200, 300));
  assert.deepEqual(xy(r.points), [[0, 32], [0, 150], [200, 150], [200, 268]]);
});

test('destino ao lado: sai e entra pelas laterais', () => {
  const r = routeEdge(action(0, 0), action(300, 40));
  assert.equal(r.exitSide, 'right');
  assert.equal(r.entrySide, 'left');
  assert.deepEqual(xy(r.points), [[96, 0], [150, 0], [150, 40], [204, 40]]);
});

test('linha de volta (destino acima): contorna pela esquerda', () => {
  const r = routeEdge(action(0, 300), action(0, 0));
  assert.equal(r.exitSide, 'left');
  assert.equal(r.entrySide, 'left');
  assert.deepEqual(xy(r.points), [[-96, 300], [-136, 300], [-136, 0], [-96, 0]]);
});

test('losango: as duas saídas não usam a mesma ponta', () => {
  const d = build({
    nodes: { d: decision('x > 1'), a: exibir('"a"'), b: exibir('"b"') },
    edges: [['d', 'a', 'true'], ['d', 'b', 'false']],
  });
  Object.assign(d.nodes[1], { y: 200 });
  Object.assign(d.nodes[2], { y: 300 });
  const routes = computeRoutes(d);
  const t = routes.get('e1');
  const f = routes.get('e2');
  assert.notEqual(t.exitSide, f.exitSide);
  assert.equal(f.exitSide, 'right');
  assert.deepEqual(xy(f.points), [[84, 0], [136, 0], [136, 300], [96, 300]]);
  assertOrthogonal(f.points);
});

function contadorPosicionado(fimX) {
  const d = build({
    nodes: {
      s: start(), init: calcular('c = 0'), d: decision('c <= 10'),
      inc: calcular('c = c + 1'), show: exibir('c'), fim: end(),
    },
    edges: [['s', 'init'], ['init', 'd'], ['d', 'fim', 'false'], ['d', 'inc', 'true'], ['inc', 'show'], ['show', 'd']],
  });
  const pos = { s: [0, -100], init: [0, 0], d: [0, 100], inc: [0, 220], show: [0, 320], fim: [fimX, 100] };
  for (const n of d.nodes) [n.x, n.y] = pos[n.id];
  return d;
}

test('contador: a linha de volta entra pela ponta esquerda do losango', () => {
  const back = computeRoutes(contadorPosicionado(300)).get('e6');
  assert.equal(back.exitSide, 'left');
  assert.equal(back.entrySide, 'left');
  assert.deepEqual(back.points[back.points.length - 1], { x: -84, y: 100 });
});

test('contador: se a saída false usa a ponta esquerda, a volta usa a direita', () => {
  const routes = computeRoutes(contadorPosicionado(-300));
  assert.equal(routes.get('e3').exitSide, 'left');
  const back = routes.get('e6');
  assert.equal(back.exitSide, 'right');
  assert.equal(back.entrySide, 'right');
  assert.deepEqual(back.points[back.points.length - 1], { x: 84, y: 100 });
});

test('rótulo fica no meio da linha', () => {
  const d = {
    nodes: [{ id: 'd', type: 'decision', x: 0, y: 0 }, { id: 'a', type: 'action', x: 0, y: 300 }],
    edges: [{ id: 'e', from: 'd', to: 'a', label: 'true' }],
  };
  assert.deepEqual(computeRoutes(d).get('e').labelAt, { x: 0, y: 156 });
});

test('nodeSize usa w/h do nó', () => {
  assert.deepEqual(nodeSize({ type: 'action', w: 240, h: 96 }), { w: 240, h: 96 });
  assert.deepEqual(nodeSize({ type: 'action' }), { w: 192, h: 64 });
});

test('clampSize limita e deixa círculos redondos', () => {
  assert.deepEqual(clampSize('action', 10, 10), { w: 192, h: 64 });
  assert.deepEqual(clampSize('action', 999, 999), { w: 480, h: 320 });
  assert.deepEqual(clampSize('start', 60, 40), { w: 60, h: 60 });
  assert.deepEqual(clampSize('decision', NaN, 90), { w: 168, h: 90 });
});

test('resizeNode mantém o canto oposto', () => {
  const n = { type: 'action', x: 0, y: 0 };
  assert.deepEqual(resizeNode(n, 'se', { x: 160, y: 60 }), { x: 30, y: 16, w: 252, h: 96 });
  const r = resizeNode(n, 'nw', { x: -200, y: -100 });
  assert.equal(r.x + r.w / 2, 96);
  assert.equal(r.y + r.h / 2, 32);
});

test('resizeNode não passa do mínimo', () => {
  const n = { type: 'action', x: 0, y: 0 };
  assert.deepEqual(resizeNode(n, 'se', { x: 0, y: 0 }), { x: 0, y: 0, w: 192, h: 64 });
});

test('resizeNode de círculo cresce por igual', () => {
  const r = resizeNode({ type: 'start', x: 0, y: 0 }, 'se', { x: 60, y: 20 });
  assert.equal(r.w, r.h);
});

test('qualquer posição: só trechos retos e números finitos', () => {
  for (const type of ['action', 'decision', 'start', 'end']) {
    for (let x = -300; x <= 300; x += 75) {
      for (let y = -300; y <= 300; y += 75) {
        const r = routeEdge({ type, x: 0, y: 0 }, { type: 'action', x, y });
        assertOrthogonal(r.points);
      }
    }
  }
});

test('pointAlong mede pelo comprimento', () => {
  const pts = [{ x: 0, y: 0 }, { x: 0, y: 100 }, { x: 100, y: 100 }];
  assert.deepEqual(pointAlong(pts, 0.75), { x: 50, y: 100 });
  assert.deepEqual(pointAlong(pts, 0), { x: 0, y: 0 });
  assert.deepEqual(pointAlong(pts, 1), { x: 100, y: 100 });
  assert.deepEqual(pointAlong([{ x: 5, y: 5 }], 0.5), { x: 5, y: 5 });
});

test('losango: duas saídas para o mesmo lado não se sobrepõem', () => {
  for (const sign of [1, -1]) {
    const d = build({
      nodes: { d: decision('x > 1'), a: exibir('"a"'), b: exibir('"b"') },
      edges: [['d', 'a', 'true'], ['d', 'b', 'false']],
    });
    Object.assign(d.nodes[1], { x: 300 * sign, y: 0 });
    Object.assign(d.nodes[2], { x: 300 * sign, y: 120 });
    const routes = computeRoutes(d);
    const t = routes.get('e1');
    const f = routes.get('e2');
    assert.notEqual(t.exitSide, f.exitSide);
    assert.equal(f.exitSide, 'bottom');
    assert.notDeepEqual(t.labelAt, f.labelAt);
    assertOrthogonal(f.points);
    assert.deepEqual(f.points[f.points.length - 1], { x: 300 * sign - 96 * sign, y: 120 });
  }
});

test('lados escolhidos na linha são respeitados', () => {
  const d = build({ nodes: { a: exibir('"a"'), b: exibir('"b"') }, edges: [['a', 'b']] });
  Object.assign(d.nodes[1], { x: 0, y: 300 });
  Object.assign(d.edges[0], { fromSide: 'right', toSide: 'right' });
  const r = computeRoutes(d).get('e1');
  assert.equal(r.exitSide, 'right');
  assert.equal(r.entrySide, 'right');
  assertOrthogonal(r.points);
});

test('trecho do meio de um Z vertical segue o mid, limitado entre as pontas', () => {
  const r = routeEdge(action(0, 0), action(200, 300), { mid: 100 });
  assert.deepEqual(xy(r.points), [[0, 32], [0, 100], [200, 100], [200, 268]]);
  assert.equal(r.middle.axis, 'y');
  assert.deepEqual(r.middle.a, { x: 0, y: 100 });
  assert.deepEqual(r.middle.b, { x: 200, y: 100 });
  const far = routeEdge(action(0, 0), action(200, 300), { mid: 999 });
  assert.equal(far.points[1].y, 268);
});

test('trecho do meio de um Z lateral anda no eixo x', () => {
  const r = routeEdge(action(0, 0), action(300, 40), { mid: 120 });
  assert.deepEqual(xy(r.points), [[96, 0], [120, 0], [120, 40], [204, 40]]);
  assert.equal(r.middle.axis, 'x');
});

test('contorno de volta: mid só pode ir mais para fora', () => {
  const r = routeEdge(action(0, 300), action(0, 0), { mid: -300 });
  assert.equal(r.points[1].x, -300);
  assert.equal(r.middle.axis, 'x');
  const inside = routeEdge(action(0, 300), action(0, 0), { mid: 0 });
  assert.equal(inside.points[1].x, -136);
});

test('reta e L ignoram o mid e não têm trecho do meio', () => {
  const straight = routeEdge(action(0, 0), action(0, 300), { mid: 50 });
  assert.deepEqual(xy(straight.points), [[0, 32], [0, 268]]);
  assert.equal(straight.middle, null);
  const l = routeEdge(action(0, 0), action(300, 300), { exitSide: 'right', entrySide: 'top', mid: 10 });
  assert.equal(l.points.length, 3);
  assert.equal(l.middle, null);
});

test('linha não entra por onde sai outra linha do mesmo elemento', () => {
  const d = build({
    nodes: { b: exibir('"b"'), a: exibir('"a"'), dd: decision('x > 1') },
    edges: [['b', 'a'], ['a', 'dd']],
  });
  const pos = { b: [100, 160], a: [360, 180], dd: [120, 300] };
  for (const n of d.nodes) [n.x, n.y] = pos[n.id];
  const routes = computeRoutes(d);
  const intoA = routes.get('e1');
  const outOfA = routes.get('e2');
  assert.notEqual(intoA.entrySide, outOfA.exitSide);
  assertOrthogonal(outOfA.points);
});

test('várias linhas podem chegar pelo mesmo lado', () => {
  const d = build({
    nodes: { a: exibir('"a"'), b: exibir('"b"'), t: exibir('"t"') },
    edges: [['a', 't'], ['b', 't']],
  });
  const pos = { a: [0, 0], b: [0, 100], t: [400, 50] };
  for (const n of d.nodes) [n.x, n.y] = pos[n.id];
  const routes = computeRoutes(d);
  assert.equal(routes.get('e1').entrySide, 'left');
  assert.equal(routes.get('e2').entrySide, 'left');
});

test('nearestSide escolhe o lado mais perto do ponto', () => {
  assert.equal(nearestSide(action(0, 0), { x: 90, y: 5 }), 'right');
  assert.equal(nearestSide(action(0, 0), { x: 0, y: -40 }), 'top');
  assert.equal(nearestSide({ type: 'decision', x: 0, y: 0 }, { x: -60, y: 10 }), 'left');
});

test('lados forçados e mid quaisquer: sempre trechos retos', () => {
  const sides = ['top', 'right', 'bottom', 'left'];
  for (const exitSide of sides) {
    for (const entrySide of sides) {
      for (const [x, y] of [[0, 0], [300, 0], [0, 300], [-200, -150], [120, 40]]) {
        for (const mid of [undefined, -500, 0, 77, 500]) {
          assertOrthogonal(routeEdge(action(0, 0), action(x, y), { exitSide, entrySide, mid }).points);
        }
      }
    }
  }
});

test('dropSide: só escolhe lado perto da borda ou fora do elemento', async () => {
  const { dropSide } = await import('../src/ui/geometry.js');
  const b = action(0, 200);
  assert.equal(dropSide(b, { x: 10, y: 205 }), null);
  assert.equal(dropSide(b, { x: 0, y: 176 }), 'top');
  assert.equal(dropSide(b, { x: -85, y: 200 }), 'left');
  assert.equal(dropSide(b, { x: 0, y: 260 }), 'bottom');
  assert.equal(dropSide(b, { x: 300, y: 200 }), 'right');
});

test('nodesInRect pega quem toca o retângulo', () => {
  const nodes = [{ id: 'a', type: 'action', x: 0, y: 0 }, { id: 'b', type: 'action', x: 400, y: 0 }];
  assert.deepEqual(nodesInRect(nodes, { x1: 70, y1: -10, x2: 200, y2: 10 }), ['a']);
  assert.deepEqual(nodesInRect(nodes, { x1: 200, y1: 10, x2: 70, y2: -10 }), ['a']);
  assert.deepEqual(nodesInRect(nodes, { x1: -100, y1: -100, x2: 500, y2: 100 }), ['a', 'b']);
  assert.deepEqual(nodesInRect(nodes, { x1: 100, y1: -10, x2: 300, y2: 10 }), []);
});

// Caixa do elemento atravessada por algum trecho da rota?
function crosses(points, node, pad = 8) {
  const { w, h } = nodeSize(node);
  const l = node.x - w / 2 - pad; const r = node.x + w / 2 + pad;
  const t = node.y - h / 2 - pad; const b = node.y + h / 2 + pad;
  for (let i = 1; i < points.length; i++) {
    const p = points[i - 1]; const q = points[i];
    if (p.y === q.y && p.y > t && p.y < b && Math.max(p.x, q.x) > l && Math.min(p.x, q.x) < r) return true;
    if (p.x === q.x && p.x > l && p.x < r && Math.max(p.y, q.y) > t && Math.min(p.y, q.y) < b) return true;
  }
  return false;
}

test('linha automática desvia de um elemento no caminho', () => {
  const d = {
    nodes: [
      { id: 'a', type: 'action', x: 0, y: 0 },
      { id: 'b', type: 'action', x: 0, y: 400 },
      { id: 'c', type: 'action', x: 0, y: 200 },
    ],
    edges: [{ id: 'e1', from: 'a', to: 'b' }],
  };
  const r = computeRoutes(d).get('e1');
  assert.equal(crosses(r.points, d.nodes[2]), false);
  assertOrthogonal(r.points);
});

test('linha automática ao lado desvia de um elemento no meio', () => {
  const d = {
    nodes: [
      { id: 'a', type: 'action', x: 0, y: 0 },
      { id: 'b', type: 'action', x: 600, y: 0 },
      { id: 'c', type: 'decision', x: 300, y: 0 },
    ],
    edges: [{ id: 'e1', from: 'a', to: 'b' }],
  };
  const r = computeRoutes(d).get('e1');
  assert.equal(crosses(r.points, d.nodes[2]), false);
  assertOrthogonal(r.points);
});

test('linha ajustada à mão não desvia', () => {
  const d = {
    nodes: [
      { id: 'a', type: 'action', x: 0, y: 0 },
      { id: 'b', type: 'action', x: 0, y: 400 },
      { id: 'c', type: 'action', x: 0, y: 200 },
    ],
    edges: [{ id: 'e1', from: 'a', to: 'b', fromSide: 'bottom', toSide: 'top' }],
  };
  assert.deepEqual(xy(computeRoutes(d).get('e1').points), [[0, 32], [0, 368]]);
});

test('linha com lados escolhidos mantém os lados e desvia pelo trecho do meio', () => {
  const d = {
    nodes: [
      { id: 'a', type: 'action', x: 0, y: 0 },
      { id: 'b', type: 'action', x: 480, y: 360 },
      { id: 'c', type: 'action', x: 240, y: 180 },
    ],
    edges: [{ id: 'e1', from: 'a', to: 'b', fromSide: 'right', toSide: 'left' }],
  };
  const r = computeRoutes(d).get('e1');
  assert.equal(r.exitSide, 'right');
  assert.equal(r.entrySide, 'left');
  assert.equal(crosses(r.points, d.nodes[2]), false);
});

test('linha com trecho do meio escolhido não muda', () => {
  const d = {
    nodes: [
      { id: 'a', type: 'action', x: 0, y: 0 },
      { id: 'b', type: 'action', x: 480, y: 360 },
      { id: 'c', type: 'action', x: 240, y: 180 },
    ],
    edges: [{ id: 'e1', from: 'a', to: 'b', mid: 240 }],
  };
  const r = computeRoutes(d).get('e1');
  assert.ok(r.points.some((p) => p.x === 240 || p.y === 240));
});

// Laço com losango no corpo: os dois ramos se juntam no incremento, que volta para o laço.
function lacoComSe() {
  return {
    nodes: [
      { id: 'h', type: 'decision', x: 360, y: 300 },
      { id: 'dd', type: 'decision', x: 360, y: 420 },
      { id: 'a', type: 'action', x: 120, y: 540 },
      { id: 'b', type: 'action', x: 600, y: 540 },
      { id: 'inc', type: 'action', x: 360, y: 660 },
      { id: 'fim', type: 'end', x: 840, y: 300 },
    ],
    edges: [
      { id: 'e1', from: 'h', to: 'dd', label: 'true' },
      { id: 'e2', from: 'h', to: 'fim', label: 'false' },
      { id: 'e3', from: 'dd', to: 'a', label: 'true' },
      { id: 'e4', from: 'dd', to: 'b', label: 'false' },
      { id: 'e5', from: 'a', to: 'inc' },
      { id: 'e6', from: 'b', to: 'inc' },
      { id: 'e7', from: 'inc', to: 'h' },
    ],
  };
}

const samePoint = (p, q) => p.x === q.x && p.y === q.y;

test('volta de laço não chega no ponto de onde sai a saída do laço', () => {
  const d = lacoComSe();
  const routes = computeRoutes(d);
  const back = routes.get('e7').points;
  const exit = routes.get('e2').points;
  assert.ok(!samePoint(back[back.length - 1], exit[0]), 'volta e saída usam a mesma ponta do losango');
  for (const id of ['e5', 'e6']) {
    const into = routes.get(id).points;
    assert.ok(!samePoint(back[0], into[into.length - 1]), `volta sai de onde ${id} chega`);
  }
  for (const n of d.nodes.filter((x) => x.id !== 'inc' && x.id !== 'h')) assert.equal(crosses(back, n), false, n.id);
  assertOrthogonal(back);
});

test('voltas de laços aninhados não se sobrepõem', () => {
  const d = {
    nodes: [
      { id: 'fora', type: 'decision', x: 360, y: 300 },
      { id: 'dentro', type: 'decision', x: 360, y: 420 },
      { id: 'corpo', type: 'action', x: 360, y: 540 },
      { id: 'incf', type: 'action', x: 600, y: 420 },
      { id: 'fim', type: 'end', x: 840, y: 300 },
    ],
    edges: [
      { id: 'e1', from: 'fora', to: 'dentro', label: 'true' },
      { id: 'e2', from: 'fora', to: 'fim', label: 'false' },
      { id: 'e3', from: 'dentro', to: 'corpo', label: 'true' },
      { id: 'e4', from: 'dentro', to: 'incf', label: 'false' },
      { id: 'e5', from: 'corpo', to: 'dentro' },
      { id: 'e6', from: 'incf', to: 'fora' },
    ],
  };
  const routes = computeRoutes(d);
  const verticals = (pts) => pts.slice(1).map((q, i) => [pts[i], q]).filter(([p, q]) => p.x === q.x && p.y !== q.y);
  for (const [p, q] of verticals(routes.get('e5').points)) {
    for (const [r, s] of verticals(routes.get('e6').points)) {
      const overlapY = Math.min(Math.max(p.y, q.y), Math.max(r.y, s.y)) - Math.max(Math.min(p.y, q.y), Math.min(r.y, s.y));
      if (overlapY > 0) assert.ok(Math.abs(p.x - r.x) >= 16, `contornos colados em x=${p.x} e x=${r.x}`);
    }
  }
  const back = routes.get('e6').points;
  const exit = routes.get('e2').points;
  assert.ok(!samePoint(back[back.length - 1], exit[0]));
  assert.equal(crosses(back, d.nodes[4]), false);
});
