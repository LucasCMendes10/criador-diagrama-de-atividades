// Gerado por scripts/build-plugin.mjs a partir de src/ — não edite à mão.
// --- lang/errors.js ---
// Erro da linguagem do aluno (análise ou execução). `code` identifica o tipo;
// campos extras (nodeId, variable...) são copiados para a instância.
class LangError extends Error {
  constructor(code, message, extra = {}) {
    super(message);
    this.name = 'LangError';
    this.code = code;
    Object.assign(this, extra);
  }
}

// --- lang/values.js ---
// Valores da linguagem: { type: 'number', value } ou { type: 'text', value }.

const NUMBER_INPUT = /^-?\d+(\.\d+)?$/;

// Converte o que o aluno digitou num Value: número (só com ponto) ou texto.
function inferInput(raw) {
  const trimmed = String(raw ?? '').trim();
  if (NUMBER_INPUT.test(trimmed)) return { type: 'number', value: Number(trimmed) };
  return { type: 'text', value: trimmed };
}

const COMMA_NUMBER_INPUT = /^-?\d+,\d+$/;

// Problema no valor digitado (só ponto vale como decimal), ou null se estiver ok.
function inputProblem(raw) {
  const trimmed = String(raw ?? '').trim();
  if (COMMA_NUMBER_INPUT.test(trimmed)) {
    return `Para decimais, use ponto: ${trimmed.replace(',', '.')} em vez de ${trimmed}`;
  }
  return null;
}

// Resposta digitada na janela de valor durante a execução: vazia não vale.
function askProblem(raw) {
  if (!String(raw ?? '').trim()) return 'Digite um valor para continuar';
  return inputProblem(raw);
}

// Texto de um Value como o aluno vê: números com no máximo 10 casas, sem zeros à direita.
function formatValue(v) {
  if (v.type === 'number') return String(Number(v.value.toFixed(10)));
  return v.value;
}

// --- lang/lexer.js ---

// Tokens: { type: 'num'|'text'|'ident'|'op'|'lparen'|'rparen'|'and'|'or'|'eof', value, pos }

const LEX_DIGIT = /[0-9]/;
const LEX_WORD_START = /[\p{L}_]/u;
const LEX_WORD_PART = /[\p{L}\p{N}_]/u;
const LEX_ASCII_WORD = /^[A-Za-z_][A-Za-z0-9_]*$/;
const LEX_TWO_CHAR_OPS = ['==', '!=', '<=', '>='];
const LEX_ONE_CHAR_OPS = '=<>+-*/%';

const lexError = (message, pos) => new LangError('PARSE', message, { pos });

function tokenize(src) {
  const tokens = [];
  let i = 0;
  while (i < src.length) {
    const ch = src[i];
    if (/\s/.test(ch)) { i++; continue; }

    if (LEX_DIGIT.test(ch)) {
      const start = i;
      while (i < src.length && LEX_DIGIT.test(src[i])) i++;
      if (src[i] === '.' && LEX_DIGIT.test(src[i + 1] ?? '')) {
        i++;
        while (i < src.length && LEX_DIGIT.test(src[i])) i++;
      }
      if (src[i] === ',' && LEX_DIGIT.test(src[i + 1] ?? '')) {
        let end = i + 1;
        while (end < src.length && LEX_DIGIT.test(src[end])) end++;
        const written = src.slice(start, end);
        throw lexError(`Para decimais, use ponto: ${written.replace(',', '.')} em vez de ${written}`, start);
      }
      if (i < src.length && LEX_WORD_START.test(src[i])) {
        let end = i;
        while (end < src.length && LEX_WORD_PART.test(src[end])) end++;
        throw lexError(`Nome de variável não pode começar com número: ${src.slice(start, end)}`, start);
      }
      tokens.push({ type: 'num', value: Number(src.slice(start, i)), pos: start });
      continue;
    }

    if (ch === '"' || ch === "'") {
      const start = i;
      const close = src.indexOf(ch, i + 1);
      if (close === -1) throw lexError(`Texto sem aspas de fechamento: ${src.slice(start)}`, start);
      tokens.push({ type: 'text', value: src.slice(i + 1, close), pos: start });
      i = close + 1;
      continue;
    }

    if (LEX_WORD_START.test(ch)) {
      const start = i;
      while (i < src.length && LEX_WORD_PART.test(src[i])) i++;
      const word = src.slice(start, i);
      if (!LEX_ASCII_WORD.test(word)) {
        throw lexError(`Nomes de variável devem ser sem acento: ${word}`, start);
      }
      if (word === 'e') tokens.push({ type: 'and', value: word, pos: start });
      else if (word === 'ou') tokens.push({ type: 'or', value: word, pos: start });
      else tokens.push({ type: 'ident', value: word, pos: start });
      continue;
    }

    if (ch === '(') { tokens.push({ type: 'lparen', value: ch, pos: i }); i++; continue; }
    if (ch === ')') { tokens.push({ type: 'rparen', value: ch, pos: i }); i++; continue; }

    const two = src.slice(i, i + 2);
    if (LEX_TWO_CHAR_OPS.includes(two)) {
      tokens.push({ type: 'op', value: two, pos: i });
      i += 2;
      continue;
    }
    if (LEX_ONE_CHAR_OPS.includes(ch)) {
      tokens.push({ type: 'op', value: ch, pos: i });
      i++;
      continue;
    }
    throw lexError(`Símbolo não reconhecido: ${ch}`, i);
  }
  tokens.push({ type: 'eof', value: null, pos: src.length });
  return tokens;
}

// --- lang/parser.js ---

const COMPARISON_OPS = ['=', '==', '!=', '<', '>', '<=', '>='];
const RESERVED_WORDS = ['e', 'ou'];
const VARIABLE_NAME = /^[A-Za-z_][A-Za-z0-9_]*$/;

const parseError = (message) => new LangError('PARSE', message);

function isValidVariableName(name) {
  return VARIABLE_NAME.test(name) && !RESERVED_WORDS.includes(name);
}

function describeToken(tok) {
  if (tok.type === 'eof') return 'o fim do texto';
  if (tok.type === 'text') return `"${tok.value}"`;
  return `"${tok.value}"`;
}

// Analisador descendente recursivo sobre a lista de tokens.
class Parser {
  constructor(src) {
    this.tokens = tokenize(src);
    this.i = 0;
  }

  peek() { return this.tokens[this.i]; }

  next() { return this.tokens[this.i++]; }

  isOp(values) {
    const tok = this.peek();
    return tok.type === 'op' && values.includes(tok.value);
  }

  expectEnd() {
    const tok = this.peek();
    if (tok.type === 'eof') return;
    if (tok.type === 'op' && COMPARISON_OPS.includes(tok.value)) {
      throw parseError('Comparações só podem ser usadas numa condição (losango)');
    }
    if (tok.type === 'and' || tok.type === 'or') {
      throw parseError(`"${tok.value}" só pode ser usado numa condição (losango)`);
    }
    throw parseError(`Não esperava ${describeToken(tok)} aqui`);
  }

  // expressão: soma/subtração > multiplicação/divisão/resto > menos unário > primário
  additive() {
    let left = this.multiplicative();
    while (this.isOp(['+', '-'])) {
      const op = this.next().value;
      left = { kind: 'bin', op, left, right: this.multiplicative() };
    }
    return left;
  }

  multiplicative() {
    let left = this.unary();
    while (this.isOp(['*', '/', '%'])) {
      const op = this.next().value;
      left = { kind: 'bin', op, left, right: this.unary() };
    }
    return left;
  }

  unary() {
    if (this.isOp(['-'])) {
      this.next();
      return { kind: 'neg', operand: this.unary() };
    }
    return this.primary();
  }

  primary() {
    const tok = this.next();
    if (tok.type === 'num') return { kind: 'num', value: tok.value };
    if (tok.type === 'text') return { kind: 'text', value: tok.value };
    if (tok.type === 'ident') return { kind: 'var', name: tok.value };
    if (tok.type === 'lparen') {
      const inner = this.additive();
      if (this.peek().type !== 'rparen') {
        throw parseError('Faltou fechar o parêntese ")"');
      }
      this.next();
      return inner;
    }
    if (tok.type === 'and' || tok.type === 'or') {
      throw parseError(`"${tok.value}" é palavra reservada e não pode ser usada como valor`);
    }
    if (tok.type === 'eof') throw parseError('A conta está incompleta');
    throw parseError(`Não esperava ${describeToken(tok)} aqui`);
  }

  // condição: ou > e > comparação (ou condição entre parênteses)
  orCondition() {
    let left = this.andCondition();
    while (this.peek().type === 'or') {
      this.next();
      left = { kind: 'or', left, right: this.andCondition() };
    }
    return left;
  }

  andCondition() {
    let left = this.atomCondition();
    while (this.peek().type === 'and') {
      this.next();
      left = { kind: 'and', left, right: this.atomCondition() };
    }
    return left;
  }

  atomCondition() {
    if (this.peek().type === 'lparen') {
      // Pode ser "(cond) e ..." ou "(a + b) / 2 > c": tenta condição e volta atrás se não servir.
      const saved = this.i;
      try {
        this.next();
        const inner = this.orCondition();
        if (this.peek().type === 'rparen') {
          this.next();
          const after = this.peek();
          if (after.type !== 'op') return inner;
        }
      } catch (err) {
        if (!(err instanceof LangError)) throw err;
      }
      this.i = saved;
    }
    return this.comparison();
  }

  comparison() {
    if (this.peek().type === 'eof') {
      throw parseError('A condição está incompleta');
    }
    const left = this.additive();
    if (!this.isOp(COMPARISON_OPS)) {
      throw parseError('A condição precisa comparar valores, por exemplo: idade < 18');
    }
    let op = this.next().value;
    if (op === '=') op = '==';
    const right = this.additive();
    if (this.isOp(COMPARISON_OPS)) {
      throw parseError('Use "e" para juntar comparações, por exemplo: a < b e b < c');
    }
    return { kind: 'compare', op, left, right };
  }
}

function parseExpression(src) {
  const parser = new Parser(src);
  if (parser.peek().type === 'eof') throw parseError('A conta está vazia');
  const expr = parser.additive();
  parser.expectEnd();
  return expr;
}

function parseCondition(src) {
  const parser = new Parser(src);
  if (parser.peek().type === 'eof') throw parseError('Escreva uma condição, por exemplo: idade < 18');
  const cond = parser.orCondition();
  parser.expectEnd();
  return cond;
}

function parseVariableName(text) {
  const name = text.trim();
  if (name === '') throw parseError('Informe o nome da variável');
  const tokens = tokenize(name);
  if (tokens[0].type === 'and' || tokens[0].type === 'or') {
    throw parseError(`"${name}" é palavra reservada e não pode ser nome de variável`);
  }
  if (tokens.length !== 2 || tokens[0].type !== 'ident') {
    throw parseError('Use só um nome de variável, sem espaços nem símbolos (letras, números e _)');
  }
  return name;
}

// Índice do "=" de atribuição: o primeiro "=" fora de aspas que não faz parte de ==, !=, <=, >=.
function findAssignment(text) {
  let quote = null;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quote) {
      if (ch === quote) quote = null;
      continue;
    }
    if (ch === '"' || ch === "'") { quote = ch; continue; }
    if (ch === '=' && !'=!<>'.includes(text[i - 1] ?? '') && text[i + 1] !== '=') return i;
  }
  return -1;
}

function parseAction(verb, text = '') {
  const source = String(text ?? '');
  switch (verb) {
    case 'receber':
      return { verb, variable: parseVariableName(source) };
    case 'calcular': {
      const at = findAssignment(source);
      if (at === -1) {
        throw parseError('Cálculo com resultado não guardado: escreva NOME = conta, por exemplo media = (n1 + n2) / 2');
      }
      const variable = parseVariableName(source.slice(0, at));
      const right = source.slice(at + 1);
      if (right.trim() === '') throw parseError('Falta a conta depois do "="');
      return { verb, variable, expr: parseExpression(right) };
    }
    case 'exibir':
      if (source.trim() === '') throw parseError('Informe o que exibir, por exemplo: "Olá " + nome');
      return { verb, expr: parseExpression(source) };
    case undefined:
    case null:
    case '':
      throw parseError('Escolha uma ação: receber, calcular ou exibir');
    default:
      throw parseError(`Ação desconhecida: ${verb}`);
  }
}

function collectVariables(ast, into = new Set()) {
  switch (ast.kind) {
    case 'var': into.add(ast.name); break;
    case 'neg': collectVariables(ast.operand, into); break;
    case 'bin':
    case 'compare':
    case 'and':
    case 'or':
      collectVariables(ast.left, into);
      collectVariables(ast.right, into);
      break;
    default: break;
  }
  return into;
}

// --- lang/evaluator.js ---

const TYPE_NAMES = { number: 'número', text: 'texto' };
const COMMA_DECIMAL = /^-?\d+,\d+$/;

const numberValue = (value) => ({ type: 'number', value });

// Acrescenta uma dica quando o aluno digitou um número com vírgula (que virou texto).
function commaHint(...values) {
  const comma = values.find((v) => v.type === 'text' && COMMA_DECIMAL.test(v.value));
  if (!comma) return '';
  return ` Dica: '${comma.value}' virou texto; use ${comma.value.replace(',', '.')}`;
}

function typeMismatch(message, ...values) {
  return new LangError('TYPE_MISMATCH', message + commaHint(...values));
}

function arithmetic(op, left, right) {
  if (op === '+' && (left.type === 'text' || right.type === 'text')) {
    return { type: 'text', value: formatValue(left) + formatValue(right) };
  }
  if (left.type !== 'number' || right.type !== 'number') {
    const textual = left.type === 'text' ? left : right;
    throw typeMismatch(`Não dá para usar "${op}" com texto ('${textual.value}')`, left, right);
  }
  const a = left.value;
  const b = right.value;
  switch (op) {
    case '+': return numberValue(a + b);
    case '-': return numberValue(a - b);
    case '*': return numberValue(a * b);
    case '/':
      if (b === 0) throw new LangError('DIVISION_BY_ZERO', 'Divisão por zero');
      return numberValue(a / b);
    case '%':
      if (b === 0) throw new LangError('DIVISION_BY_ZERO', 'Resto de divisão por zero');
      return numberValue(a % b);
    default:
      throw new LangError('PARSE', `Operador desconhecido: ${op}`);
  }
}

function evaluate(expr, env) {
  switch (expr.kind) {
    case 'num': return numberValue(expr.value);
    case 'text': return { type: 'text', value: expr.value };
    case 'var': {
      if (!env.has(expr.name)) {
        throw new LangError('UNDEFINED_VARIABLE', `A variável ${expr.name} ainda não foi criada neste caminho`, { variable: expr.name });
      }
      return env.get(expr.name);
    }
    case 'neg': {
      const v = evaluate(expr.operand, env);
      if (v.type !== 'number') throw typeMismatch(`Não dá para usar "-" com texto ('${v.value}')`, v);
      return numberValue(-v.value);
    }
    case 'bin':
      return arithmetic(expr.op, evaluate(expr.left, env), evaluate(expr.right, env));
    default:
      throw new LangError('PARSE', 'Expressão inválida');
  }
}

function compare(op, left, right) {
  if (left.type !== right.type) {
    throw typeMismatch(`Não dá para comparar ${TYPE_NAMES[left.type]} com ${TYPE_NAMES[right.type]}`, left, right);
  }
  // Números comparados com o mesmo arredondamento que o exibir mostra (0.1 + 0.2 = 0.3).
  const a = left.type === 'number' ? Number(left.value.toFixed(10)) : left.value;
  const b = right.type === 'number' ? Number(right.value.toFixed(10)) : right.value;
  const order = left.type === 'number' ? Math.sign(a - b) : Math.sign(a.localeCompare(b, 'pt-BR'));
  switch (op) {
    case '==': return a === b;
    case '!=': return a !== b;
    case '<': return order < 0;
    case '>': return order > 0;
    case '<=': return order <= 0;
    case '>=': return order >= 0;
    default: throw new LangError('PARSE', `Comparação desconhecida: ${op}`);
  }
}

function evaluateCondition(cond, env) {
  switch (cond.kind) {
    case 'and': return evaluateCondition(cond.left, env) && evaluateCondition(cond.right, env);
    case 'or': return evaluateCondition(cond.left, env) || evaluateCondition(cond.right, env);
    case 'compare': return compare(cond.op, evaluate(cond.left, env), evaluate(cond.right, env));
    default: throw new LangError('PARSE', 'Condição inválida');
  }
}

// --- model/diagram.js ---
// Conteúdo de uma aba (nós, linhas, cenários) e as regras de edição.

const CIRCLE_TYPES = ['start', 'end'];

function randomId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return `d${Date.now().toString(36)}${Math.random().toString(36).slice(2)}`;
}

function nextId(items, prefix) {
  let max = 0;
  for (const item of items) {
    const match = new RegExp(`^${prefix}(\\d+)$`).exec(item.id);
    if (match) max = Math.max(max, Number(match[1]));
  }
  return `${prefix}${max + 1}`;
}

// Tamanho padrão (mínimo) e máximo de cada tipo de elemento. Círculos: largura = altura.
const NODE_LIMITS = {
  start: { minW: 36, minH: 36, maxW: 96, maxH: 96 },
  end: { minW: 36, minH: 36, maxW: 96, maxH: 96 },
  action: { minW: 192, minH: 64, maxW: 480, maxH: 320 },
  decision: { minW: 168, minH: 88, maxW: 480, maxH: 320 },
};

// Tamanho dentro dos limites do tipo; valor que não é número vira o padrão.
function clampSize(type, w, h) {
  const lim = NODE_LIMITS[type] ?? NODE_LIMITS.action;
  const fit = (v, min, max) => (Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : min);
  if (type === 'start' || type === 'end') {
    const side = fit(Math.max(Number.isFinite(w) ? w : 0, Number.isFinite(h) ? h : 0), lim.minW, lim.maxW);
    return { w: side, h: side };
  }
  return { w: fit(w, lim.minW, lim.maxW), h: fit(h, lim.minH, lim.maxH) };
}

function createDiagram() {
  return { nodes: [], edges: [], scenarios: [] };
}

function addNode(d, type, props = {}) {
  const node = { id: nextId(d.nodes, 'n'), type, x: 0, y: 0, ...props };
  d.nodes.push(node);
  return node;
}

function getNode(d, id) {
  return d.nodes.find((n) => n.id === id);
}

function updateNode(d, id, patch) {
  const node = getNode(d, id);
  if (node) Object.assign(node, patch);
}

function removeNode(d, id) {
  d.nodes = d.nodes.filter((n) => n.id !== id);
  d.edges = d.edges.filter((e) => e.from !== id && e.to !== id);
}

function removeNodes(d, ids) {
  const gone = new Set(ids);
  d.nodes = d.nodes.filter((n) => !gone.has(n.id));
  d.edges = d.edges.filter((e) => !gone.has(e.from) && !gone.has(e.to));
}

// Cópia dos nós escolhidos e das linhas que ligam dois deles (linhas para fora ficam de fora).
function copyNodes(d, ids) {
  const keep = new Set(ids);
  return structuredClone({
    nodes: d.nodes.filter((n) => keep.has(n.id)),
    edges: d.edges.filter((e) => keep.has(e.from) && keep.has(e.to)),
  });
}

// Canto superior esquerdo do grupo copiado.
function clipBounds(clip) {
  let minX = Infinity;
  let minY = Infinity;
  for (const n of clip.nodes) {
    const { w, h } = clampSize(n.type, n.w, n.h);
    minX = Math.min(minX, n.x - w / 2);
    minY = Math.min(minY, n.y - h / 2);
  }
  return Number.isFinite(minX) ? { minX, minY } : { minX: 0, minY: 0 };
}

// Cola uma cópia com ids novos, deslocada de dx/dy. Se a aba já tem círculo de saída,
// o do grupo (e as linhas dele) não é colado: skippedEnd = true.
function pasteClip(d, clip, { dx = 0, dy = 0 } = {}) {
  const hasEnd = d.nodes.some((n) => n.type === 'end');
  const idMap = new Map();
  let skippedEnd = false;
  for (const src of clip.nodes) {
    if (src.type === 'end' && hasEnd) { skippedEnd = true; continue; }
    const node = { ...structuredClone(src), id: nextId(d.nodes, 'n'), x: src.x + dx, y: src.y + dy };
    d.nodes.push(node);
    idMap.set(src.id, node.id);
  }
  for (const src of clip.edges) {
    if (!idMap.has(src.from) || !idMap.has(src.to)) continue;
    const edge = { ...structuredClone(src), id: nextId(d.edges, 'e'), from: idMap.get(src.from), to: idMap.get(src.to) };
    delete edge.mid;
    d.edges.push(edge);
  }
  return { nodeIds: [...idMap.values()], skippedEnd };
}

function removeEdge(d, id) {
  d.edges = d.edges.filter((e) => e.id !== id);
}

function outgoing(d, id) {
  return d.edges.filter((e) => e.from === id);
}

function incoming(d, id) {
  return d.edges.filter((e) => e.to === id);
}

// Rótulo da próxima saída de um losango: 'ask' (perguntar), o restante, ou null.
function newEdgeLabel(d, fromId) {
  const from = getNode(d, fromId);
  if (!from || from.type !== 'decision') return null;
  const used = outgoing(d, fromId).map((e) => e.label);
  if (used.length === 0) return 'ask';
  if (used.length >= 2) return null;
  return used[0] === 'true' ? 'false' : 'true';
}

function connect(d, fromId, toId, label) {
  let from = getNode(d, fromId);
  let to = getNode(d, toId);
  if (!from || !to) return { ok: false, reason: 'SELF' };
  if (from.id === to.id) return { ok: false, reason: 'SELF' };
  if (CIRCLE_TYPES.includes(from.type) && CIRCLE_TYPES.includes(to.type)) {
    return { ok: false, reason: 'BOTH_CIRCLES' };
  }
  if (from.type === 'end' || to.type === 'start') [from, to] = [to, from];
  if (to.type === 'start') return { ok: false, reason: 'INTO_START' };
  if (from.type === 'end') return { ok: false, reason: 'FROM_END' };

  const exits = outgoing(d, from.id);
  if (exits.some((e) => e.to === to.id)) return { ok: false, reason: 'DUPLICATE' };

  let edgeLabel;
  if (from.type === 'decision') {
    if (exits.length >= 2) return { ok: false, reason: 'DECISION_FULL' };
    if (exits.length === 0) {
      if (label !== 'true' && label !== 'false') return { ok: false, reason: 'LABEL_REQUIRED' };
      edgeLabel = label;
    } else {
      const remaining = exits[0].label === 'true' ? 'false' : 'true';
      if (label && label !== remaining) return { ok: false, reason: 'LABEL_TAKEN' };
      edgeLabel = remaining;
    }
  } else if (exits.length >= 1) {
    return { ok: false, reason: 'ACTION_HAS_EXIT' };
  }

  const edge = { id: nextId(d.edges, 'e'), from: from.id, to: to.id };
  if (edgeLabel) edge.label = edgeLabel;
  d.edges.push(edge);
  return { ok: true, edge };
}

const CONNECTION_MESSAGES = {
  SELF: 'Não dá para ligar um elemento a ele mesmo',
  BOTH_CIRCLES: 'Não dá para ligar a entrada ou a saída diretamente a outro círculo',
  DUPLICATE: 'Esses elementos já estão ligados',
  ACTION_HAS_EXIT: 'Este elemento já tem uma saída; cada retângulo (e a entrada) só pode ter uma',
  DECISION_FULL: 'Um losango só pode ter duas saídas: true e false',
  LABEL_REQUIRED: 'Escolha se esta saída do losango é true ou false',
  LABEL_TAKEN: 'Este losango já tem essa saída',
  INTO_START: 'Nenhuma linha pode chegar no círculo de entrada',
  FROM_END: 'Nenhuma linha pode sair do círculo de saída',
};

function connectionMessage(reason) {
  return CONNECTION_MESSAGES[reason] ?? 'Não foi possível ligar esses elementos';
}

function addScenario(d, props = {}) {
  const scenario = {
    id: nextId(d.scenarios, 's'),
    name: '',
    inputs: {},
    expectedOutputs: [],
    hideExpected: false,
    ...props,
  };
  delete scenario.expectedEnd;
  d.scenarios.push(scenario);
  return scenario;
}

function updateScenario(d, id, patch) {
  const scenario = d.scenarios.find((s) => s.id === id);
  if (scenario) Object.assign(scenario, patch);
}

function removeScenario(d, id) {
  d.scenarios = d.scenarios.filter((s) => s.id !== id);
}

// --- model/project.js ---

// Projeto (formato JSON version 2): várias abas, cada uma um diagrama independente.
// { version, id, settings: { showArrows, useForm, studentMode }, activeTabId,
//   tabs: [{ id, name, rule, nodes, edges, scenarios }] }  (rule: HTML da regra de negócio)

const PROJECT_VERSION = 2;
const PROJECT_SETTINGS = { showArrows: true, useForm: true, studentMode: false };
const NOT_A_PROJECT = 'Este arquivo não é um projeto desta ferramenta';

const clone = (v) => structuredClone(v);

function freeTabName(p) {
  const used = new Set(p.tabs.map((t) => t.name));
  let n = 1;
  while (used.has(`Diagrama ${n}`)) n++;
  return `Diagrama ${n}`;
}

function uniqueName(p, name) {
  const used = new Set(p.tabs.map((t) => t.name));
  if (!used.has(name)) return name;
  let n = 2;
  while (used.has(`${name} (${n})`)) n++;
  return `${name} (${n})`;
}

function createTab(p, name) {
  // Começa vazia: o aluno precisa lembrar de colocar a entrada e a saída.
  return { id: nextId(p.tabs, 't'), name: name ?? freeTabName(p), rule: '', ...createDiagram() };
}

function createProject() {
  const p = { version: PROJECT_VERSION, id: randomId(), settings: { ...PROJECT_SETTINGS }, activeTabId: null, tabs: [] };
  const tab = createTab(p);
  p.tabs.push(tab);
  p.activeTabId = tab.id;
  return p;
}

function getActiveTab(p) {
  return p.tabs.find((t) => t.id === p.activeTabId) ?? p.tabs[0];
}

function setActiveTab(p, id) {
  if (p.tabs.some((t) => t.id === id)) p.activeTabId = id;
}

function addTab(p) {
  const tab = createTab(p);
  p.tabs.push(tab);
  p.activeTabId = tab.id;
  return tab;
}

function renameTab(p, id, name) {
  const tab = p.tabs.find((t) => t.id === id);
  const trimmed = String(name ?? '').trim();
  if (tab && trimmed) tab.name = trimmed;
}

function duplicateTab(p, id) {
  const index = p.tabs.findIndex((t) => t.id === id);
  if (index === -1) return null;
  const copy = { ...clone(p.tabs[index]), id: nextId(p.tabs, 't') };
  copy.name = uniqueName(p, `${p.tabs[index].name} (cópia)`);
  p.tabs.splice(index + 1, 0, copy);
  p.activeTabId = copy.id;
  return copy;
}

function removeTab(p, id) {
  const index = p.tabs.findIndex((t) => t.id === id);
  if (index === -1 || p.tabs.length === 1) return false;
  p.tabs.splice(index, 1);
  if (p.activeTabId === id) p.activeTabId = (p.tabs[index] ?? p.tabs[index - 1]).id;
  return true;
}

// Junta as abas de outro projeto. Um exercício em modo aluno não é aberto assim
// (as abas viriam com a regra e os cenários destravados): devolve 0.
function mergeTabs(p, other) {
  if (other.settings?.studentMode) return 0;
  for (const tab of other.tabs) {
    const copy = { ...clone(tab), id: nextId(p.tabs, 't') };
    copy.name = uniqueName(p, tab.name);
    p.tabs.push(copy);
  }
  return other.tabs.length;
}

// Projeto só com as abas escolhidas. studentMode liga o modo aluno; um projeto que já está
// em modo aluno nunca sai dele.
function subsetProject(p, tabIds, { studentMode = false } = {}) {
  const tabs = p.tabs.filter((t) => tabIds.includes(t.id)).map(clone);
  const settings = { ...p.settings, studentMode: Boolean(p.settings.studentMode || studentMode) };
  return { version: PROJECT_VERSION, id: randomId(), settings, activeTabId: tabs[0]?.id ?? null, tabs };
}

function serializeProject(p) {
  return JSON.stringify(p);
}

const asText = (v) => (v === undefined || v === null ? '' : String(v));

const NODE_TYPES = ['start', 'end', 'action', 'decision'];
const isObject = (v) => v !== null && typeof v === 'object' && !Array.isArray(v);
const isId = (v) => typeof v === 'string' && v !== '';

// Dados vindos de fora (ex.: plugin) podem trazer números onde esperamos texto.
function normalizeNode(node) {
  if (!isObject(node) || !isId(node.id) || !NODE_TYPES.includes(node.type)) throw new Error(NOT_A_PROJECT);
  const n = { ...node, x: Number(node.x) || 0, y: Number(node.y) || 0 };
  for (const key of ['text', 'condition']) {
    if (key in n) n[key] = asText(n[key]);
  }
  delete n.name;
  if (Number.isFinite(node.w) && Number.isFinite(node.h)) Object.assign(n, clampSize(n.type, node.w, node.h));
  else { delete n.w; delete n.h; }
  return n;
}

function normalizeScenario(s, i) {
  const inputs = {};
  for (const [k, v] of Object.entries(s?.inputs ?? {})) inputs[k] = asText(v);
  return {
    id: asText(s?.id) || `s${i + 1}`,
    name: asText(s?.name),
    inputs,
    expectedOutputs: Array.isArray(s?.expectedOutputs) ? s.expectedOutputs.map(asText) : [],
    hideExpected: Boolean(s?.hideExpected),
  };
}

function normalizeEdge(edge) {
  if (!isObject(edge) || !isId(edge.id) || !isId(edge.from) || !isId(edge.to)) throw new Error(NOT_A_PROJECT);
  const e = { id: edge.id, from: edge.from, to: edge.to };
  if (edge.label === 'true' || edge.label === 'false') e.label = edge.label;
  const sides = ['top', 'right', 'bottom', 'left'];
  if (sides.includes(edge.fromSide)) e.fromSide = edge.fromSide;
  if (sides.includes(edge.toSide)) e.toSide = edge.toSide;
  if (Number.isFinite(edge.mid)) e.mid = edge.mid;
  return e;
}

function normalizeTab(tab, i) {
  if (!isObject(tab) || !Array.isArray(tab.nodes) || !Array.isArray(tab.edges)) throw new Error(NOT_A_PROJECT);
  return {
    id: asText(tab.id) || `t${i + 1}`,
    name: asText(tab.name).trim() || `Diagrama ${i + 1}`,
    rule: asText(tab.rule),
    nodes: tab.nodes.map(normalizeNode),
    edges: tab.edges.map(normalizeEdge),
    scenarios: Array.isArray(tab.scenarios) ? tab.scenarios.map(normalizeScenario) : [],
  };
}

function deserializeProject(json) {
  let data;
  try {
    data = JSON.parse(json);
  } catch {
    throw new Error(NOT_A_PROJECT);
  }
  if (!data || typeof data !== 'object' || data.version !== PROJECT_VERSION
    || !Array.isArray(data.tabs) || data.tabs.length === 0) {
    throw new Error(NOT_A_PROJECT);
  }
  const tabs = [];
  for (const [i, raw] of data.tabs.entries()) {
    const tab = normalizeTab(raw, i);
    if (tabs.some((t) => t.id === tab.id)) tab.id = nextId(tabs, 't');
    tabs.push(tab);
  }
  const settings = { ...PROJECT_SETTINGS };
  for (const key of Object.keys(PROJECT_SETTINGS)) {
    if (typeof data.settings?.[key] === 'boolean') settings[key] = data.settings[key];
  }
  return {
    version: PROJECT_VERSION,
    id: typeof data.id === 'string' && data.id ? data.id : randomId(),
    settings,
    activeTabId: tabs.some((t) => t.id === data.activeTabId) ? data.activeTabId : tabs[0].id,
    tabs,
  };
}

// --- engine/analysis.js ---

// Ação analisada do nó, ou null se o texto for inválido.
function safeAction(node) {
  try {
    return parseAction(node.verb, node.text);
  } catch {
    return null;
  }
}

function safeCondition(node) {
  try {
    return parseCondition(node.condition ?? '');
  } catch {
    return null;
  }
}

// Variáveis criadas/alteradas pelo nó.
function nodeDefs(node) {
  if (node.type !== 'action') return [];
  const action = safeAction(node);
  if (!action || action.verb === 'exibir') return [];
  return [action.variable];
}

// Variáveis lidas pelo nó.
function nodeUses(node) {
  if (node.type === 'decision') {
    const cond = safeCondition(node);
    return cond ? [...collectVariables(cond)] : [];
  }
  if (node.type !== 'action') return [];
  const action = safeAction(node);
  if (!action || action.verb === 'receber') return [];
  return [...collectVariables(action.expr)];
}

// Variáveis de "receber", na ordem dos nós e sem repetição.
function receberVariables(d) {
  const names = [];
  for (const node of d.nodes) {
    if (node.type !== 'action' || node.verb !== 'receber') continue;
    const action = safeAction(node);
    if (action && !names.includes(action.variable)) names.push(action.variable);
  }
  return names;
}

// --- engine/validator.js ---

// Issue: { severity: 'error'|'warning', code, nodeId?, message }

const issueError = (code, message, nodeId) => ({ severity: 'error', code, nodeId, message });
const issueWarning = (code, message, nodeId) => ({ severity: 'warning', code, nodeId, message });

// Falta de entrada/saída só é avisada ao executar (o aluno deve lembrar sozinho).
const RUN_ONLY_CODES = ['NO_START', 'NO_END'];

// Problemas mostrados no quadro enquanto o aluno desenha.
function boardIssues(issues) {
  return issues.filter((i) => !RUN_ONLY_CODES.includes(i.code));
}

function hasErrors(issues) {
  return issues.some((i) => i.severity === 'error');
}

function reachableFrom(d, startIds) {
  const seen = new Set(startIds);
  const queue = [...startIds];
  while (queue.length) {
    const id = queue.shift();
    for (const e of outgoing(d, id)) {
      if (!seen.has(e.to)) { seen.add(e.to); queue.push(e.to); }
    }
  }
  return seen;
}

function reachingTo(d, targetIds) {
  const seen = new Set(targetIds);
  const queue = [...targetIds];
  while (queue.length) {
    const id = queue.shift();
    for (const e of incoming(d, id)) {
      if (!seen.has(e.from)) { seen.add(e.from); queue.push(e.from); }
    }
  }
  return seen;
}

function checkStructure(d, issues) {
  const starts = d.nodes.filter((n) => n.type === 'start');
  if (starts.length === 0) issues.push(issueError('NO_START', 'Falta o círculo verde de entrada'));
  if (starts.length > 1) {
    for (const s of starts) issues.push(issueError('MULTIPLE_START', 'Só pode existir um círculo verde de entrada', s.id));
  }
  const ends = d.nodes.filter((n) => n.type === 'end');
  if (ends.length === 0) issues.push(issueError('NO_END', 'Falta o círculo vermelho de saída'));
  if (ends.length > 1) {
    for (const e of ends) {
      issues.push(issueError('MULTIPLE_END', 'Só pode existir um círculo de saída; ligue todos os caminhos a ele', e.id));
    }
  }

  for (const node of d.nodes) {
    const exits = outgoing(d, node.id);
    if (exits.length === 0 && incoming(d, node.id).length === 0) {
      issues.push(issueError('ISOLATED', 'Este elemento não está ligado a nada', node.id));
      continue;
    }
    if (node.type === 'action' && exits.length === 0) {
      issues.push(issueError('ACTION_NO_EXIT', 'Este retângulo não tem linha de saída', node.id));
    }
    if (node.type === 'decision') {
      if (exits.length === 0) {
        issues.push(issueError('DECISION_NO_EXIT', 'Este losango não tem nenhuma saída', node.id));
      } else if (exits.length === 1) {
        const missing = exits[0].label === 'true' ? 'false' : 'true';
        issues.push(issueWarning('DECISION_ONE_BRANCH',
          `Este losango tem só a saída ${exits[0].label}; se o resultado for ${missing}, a bolinha vai parar aqui`, node.id));
      }
    }
  }
}

function checkTexts(d, issues) {
  for (const node of d.nodes) {
    try {
      if (node.type === 'action') parseAction(node.verb, node.text);
      if (node.type === 'decision') parseCondition(node.condition ?? '');
    } catch (err) {
      issues.push(issueError('INVALID_TEXT', err.message, node.id));
    }
  }

  const byName = new Map();
  for (const node of d.nodes) {
    if (node.type !== 'action' || node.verb !== 'receber') continue;
    for (const name of nodeDefs(node)) {
      if (!byName.has(name)) byName.set(name, []);
      byName.get(name).push(node.id);
    }
  }
  for (const [name, ids] of byName) {
    if (ids.length < 2) continue;
    for (const id of ids) {
      issues.push(issueError('DUPLICATE_RECEBER',
        `A variável ${name} já é recebida em outro retângulo; use um nome diferente`, id));
    }
  }
}

// Caminho que não chega na saída: marca só onde ele quebra, e não tudo o que vem antes.
// Entre os elementos travados (alcançáveis e sem caminho até a saída), os "fundos" são os grupos
// de onde a bolinha não sai para outro elemento travado: um beco sem saída (já tem erro próprio)
// ou um laço fechado (marca os losangos dele, ou todos se não houver losango).
function checkPaths(d, issues, reachable) {
  const ends = d.nodes.filter((n) => n.type === 'end').map((n) => n.id);
  if (ends.length === 0) return;
  const canFinish = reachingTo(d, ends);
  const stuck = new Set([...reachable].filter((id) => !canFinish.has(id)));
  if (stuck.size === 0) return;
  const flagged = new Set(issues.filter((i) => i.code === 'ACTION_NO_EXIT' || i.code === 'DECISION_NO_EXIT').map((i) => i.nodeId));
  const byId = new Map(d.nodes.map((n) => [n.id, n]));
  for (const component of stronglyConnected(d, stuck)) {
    const members = new Set(component);
    const leavesToStuck = component.some((id) => outgoing(d, id).some((e) => stuck.has(e.to) && !members.has(e.to)));
    if (leavesToStuck) continue; // o problema está mais adiante
    const loop = component.length > 1 || outgoing(d, component[0]).some((e) => e.to === component[0]);
    if (!loop) {
      if (!flagged.has(component[0])) {
        issues.push(issueError('NO_PATH_TO_END', 'Daqui a bolinha nunca chega num círculo vermelho de saída', component[0]));
      }
      continue;
    }
    const decisions = component.filter((id) => byId.get(id).type === 'decision');
    for (const id of decisions.length ? decisions : component) {
      issues.push(issueError('NO_PATH_TO_END', 'Este laço nunca deixa a bolinha chegar na saída', id));
    }
  }
}

// Elementos ligados que nenhum caminho da entrada alcança: a bolinha nunca passa por eles.
function checkReachability(d, issues, reachable) {
  const isolated = new Set(issues.filter((i) => i.code === 'ISOLATED').map((i) => i.nodeId));
  for (const node of d.nodes) {
    if (reachable.has(node.id) || isolated.has(node.id)) continue;
    issues.push(issueWarning('UNREACHABLE',
      'A bolinha nunca passa por aqui: nenhum caminho da entrada chega neste elemento', node.id));
  }
}

// Variáveis definidas em todos os caminhos (must) e em algum caminho (may) até cada nó.
function checkVariables(d, issues, startId, reachable) {
  const nodes = d.nodes.filter((n) => reachable.has(n.id));
  const all = new Set(nodes.flatMap(nodeDefs));
  const mustOut = new Map(nodes.map((n) => [n.id, new Set(all)]));
  const mayOut = new Map(nodes.map((n) => [n.id, new Set()]));
  const mustIn = new Map();
  const mayIn = new Map();

  let changed = true;
  while (changed) {
    changed = false;
    for (const node of nodes) {
      const preds = incoming(d, node.id).map((e) => e.from).filter((id) => reachable.has(id));
      let must;
      const may = new Set();
      if (node.id === startId) {
        must = new Set();
      } else {
        must = null;
        for (const p of preds) {
          const out = mustOut.get(p);
          must = must ? new Set([...must].filter((v) => out.has(v))) : new Set(out);
          for (const v of mayOut.get(p)) may.add(v);
        }
        must ??= new Set();
      }
      mustIn.set(node.id, must);
      mayIn.set(node.id, may);
      const defs = nodeDefs(node);
      const newMust = new Set([...must, ...defs]);
      const newMay = new Set([...may, ...defs]);
      if (newMust.size !== mustOut.get(node.id).size || [...newMust].some((v) => !mustOut.get(node.id).has(v))) {
        mustOut.set(node.id, newMust);
        changed = true;
      }
      if (newMay.size !== mayOut.get(node.id).size) {
        mayOut.set(node.id, newMay);
        changed = true;
      }
    }
  }

  for (const node of nodes) {
    for (const name of new Set(nodeUses(node))) {
      if (!mayIn.get(node.id).has(name)) {
        issues.push(issueError('UNDEFINED_VARIABLE',
          `A variável ${name} é usada aqui, mas nenhum passo antes cria ela`, node.id));
      } else if (!mustIn.get(node.id).has(name)) {
        issues.push(issueWarning('MAYBE_UNDEFINED',
          `A variável ${name} só é criada em alguns caminhos até aqui; em outros ela não vai existir`, node.id));
      }
    }
  }
}

// Componentes fortemente conexos (Tarjan) para achar laços; keep limita a um grupo de elementos.
function stronglyConnected(d, keep = null) {
  let index = 0;
  const indices = new Map();
  const low = new Map();
  const stack = [];
  const onStack = new Set();
  const components = [];

  function visit(id) {
    indices.set(id, index);
    low.set(id, index);
    index++;
    stack.push(id);
    onStack.add(id);
    for (const e of outgoing(d, id)) {
      if (keep && !keep.has(e.to)) continue;
      if (!indices.has(e.to)) {
        visit(e.to);
        low.set(id, Math.min(low.get(id), low.get(e.to)));
      } else if (onStack.has(e.to)) {
        low.set(id, Math.min(low.get(id), indices.get(e.to)));
      }
    }
    if (low.get(id) === indices.get(id)) {
      const component = [];
      let member;
      do {
        member = stack.pop();
        onStack.delete(member);
        component.push(member);
      } while (member !== id);
      components.push(component);
    }
  }

  for (const node of d.nodes) {
    if (keep && !keep.has(node.id)) continue;
    if (!indices.has(node.id)) visit(node.id);
  }
  return components;
}

function checkLoops(d, issues) {
  const byId = new Map(d.nodes.map((n) => [n.id, n]));
  for (const component of stronglyConnected(d)) {
    if (component.length < 2) continue;
    const members = new Set(component);
    const changedInLoop = new Set(component.flatMap((id) => nodeDefs(byId.get(id))));
    for (const id of component) {
      const node = byId.get(id);
      if (node.type !== 'decision') continue;
      // Só o losango que pode sair do laço decide se ele termina; um "se" interno não.
      if (!outgoing(d, id).some((e) => !members.has(e.to))) continue;
      const uses = nodeUses(node);
      if (uses.length > 0 && !uses.some((v) => changedInLoop.has(v))) {
        issues.push(issueWarning('LOOP_NO_CHANGE',
          'Nenhum passo dentro deste laço muda as variáveis da condição; o resultado nunca vai mudar', id));
      }
    }
  }
}

function validate(d) {
  const issues = [];
  checkStructure(d, issues);
  checkTexts(d, issues);
  const starts = d.nodes.filter((n) => n.type === 'start');
  if (starts.length === 1) {
    const reachable = reachableFrom(d, [starts[0].id]);
    checkPaths(d, issues, reachable);
    checkReachability(d, issues, reachable);
    checkVariables(d, issues, starts[0].id, reachable);
  }
  checkLoops(d, issues);
  return issues;
}

// --- engine/loops.js ---

// Estrutura dos laços a partir da entrada:
// - linha de volta: u→h em que h vem antes de u em todo caminho da entrada (h domina u);
// - corpo do laço de h: h mais tudo que chega numa linha de volta de h sem passar por h.
// Retorna { backEdges: Map<edgeId, headerId>, loopBody: Map<headerId, Set<nodeId>> }.
function analyzeLoops(d) {
  const backEdges = new Map();
  const loopBody = new Map();
  const start = d.nodes.find((n) => n.type === 'start');
  if (!start) return { backEdges, loopBody };

  const order = [start.id];
  const reachable = new Set(order);
  for (let i = 0; i < order.length; i++) {
    for (const e of outgoing(d, order[i])) {
      if (!reachable.has(e.to) && getNode(d, e.to)) {
        reachable.add(e.to);
        order.push(e.to);
      }
    }
  }

  const dom = new Map(order.map((id) => [id, id === start.id ? new Set([id]) : new Set(order)]));
  let changed = true;
  while (changed) {
    changed = false;
    for (const id of order) {
      if (id === start.id) continue;
      let next = null;
      for (const e of incoming(d, id)) {
        if (!reachable.has(e.from)) continue;
        const p = dom.get(e.from);
        next = next ? new Set([...next].filter((x) => p.has(x))) : new Set(p);
      }
      next = next ?? new Set();
      next.add(id);
      if (next.size !== dom.get(id).size) {
        dom.set(id, next);
        changed = true;
      }
    }
  }

  for (const e of d.edges) {
    if (!reachable.has(e.from) || !reachable.has(e.to)) continue;
    if (!dom.get(e.from).has(e.to)) continue;
    const header = e.to;
    backEdges.set(e.id, header);
    const body = loopBody.get(header) ?? new Set([header]);
    const stack = [e.from];
    while (stack.length) {
      const n = stack.pop();
      if (body.has(n)) continue;
      body.add(n);
      for (const p of incoming(d, n)) if (reachable.has(p.from)) stack.push(p.from);
    }
    loopBody.set(header, body);
  }
  return { backEdges, loopBody };
}

// --- engine/interpreter.js ---

const DEFAULT_LOOP_LIMIT = 100;
const DEFAULT_STEP_LIMIT = 10000;

const positiveInt = (v, fallback) => (Number.isInteger(v) && v > 0 ? v : fallback);

// Execução passo a passo: cada step() leva a bolinha a um elemento e o executa.
// Eventos: visit | ask | end | error (ver plano, Task 6).
class Run {
  constructor(d, { inputs = {}, loopLimit, stepLimit } = {}) {
    this.diagram = d;
    this.inputs = inputs;
    this.loopLimit = positiveInt(loopLimit, DEFAULT_LOOP_LIMIT);
    this.stepLimit = positiveInt(stepLimit, DEFAULT_STEP_LIMIT);
    this.loops = analyzeLoops(d);
    this.laps = new Map(); // início do laço → voltas desde que a bolinha entrou nele
    this.status = 'ready';
    this.env = new Map();
    this.outputs = [];
    this.steps = 0;
    this.current = null;
    this.nextEdge = null;
    this.pendingVariable = null;
  }

  step() {
    if (this.status === 'waiting') throw new Error('A execução está esperando um valor (provideInput)');
    if (this.status === 'ended' || this.status === 'error') throw new Error('A execução já terminou');

    if (this.status === 'ready') {
      this.status = 'running';
      const start = this.diagram.nodes.find((n) => n.type === 'start');
      if (!start) return this.fail('NO_PATH', 'Falta o círculo verde de entrada', null);
      return this.enter(start, null);
    }

    const node = this.current;
    const edge = node.type === 'decision' ? this.nextEdge : outgoing(this.diagram, node.id)[0];
    if (!edge) {
      return this.fail('NO_PATH', 'Caminho sem fim: não há linha saindo daqui', node.id);
    }
    const target = getNode(this.diagram, edge.to);
    if (!target) return this.fail('NO_PATH', 'Caminho sem fim: a linha não leva a nenhum elemento', node.id);
    // Entrar no início de um laço vindo de fora zera a contagem; cada linha de volta é uma volta.
    const body = this.loops.loopBody.get(target.id);
    if (body && !body.has(node.id)) this.laps.set(target.id, 0);
    const header = this.loops.backEdges.get(edge.id);
    if (header) {
      const laps = (this.laps.get(header) ?? 0) + 1;
      this.laps.set(header, laps);
      if (laps > this.loopLimit) {
        return this.fail('LOOP_LIMIT', `Possível loop infinito: este laço passou de ${this.loopLimit} voltas`, header);
      }
    }
    return this.enter(target, edge.id);
  }

  provideInput(raw) {
    if (this.status !== 'waiting') throw new Error('A execução não está esperando um valor');
    this.env.set(this.pendingVariable, inferInput(raw));
    this.pendingVariable = null;
    this.status = 'running';
  }

  fail(code, message, nodeId, extra = {}) {
    this.status = 'error';
    return { type: 'error', code, message, nodeId, ...extra };
  }

  enter(node, viaEdgeId) {
    if (this.steps >= this.stepLimit) {
      return this.fail('STEP_LIMIT',
        `Possível loop infinito: a bolinha passou por ${this.stepLimit} elementos sem chegar ao fim`, node.id);
    }
    this.steps++;
    this.current = node;
    this.nextEdge = null;
    try {
      return this.execute(node, viaEdgeId);
    } catch (err) {
      if (!(err instanceof LangError)) throw err;
      const extra = err.variable ? { variable: err.variable } : {};
      return this.fail(err.code, err.message, node.id, extra);
    }
  }

  execute(node, viaEdgeId) {
    const visit = { type: 'visit', nodeId: node.id, viaEdgeId };
    switch (node.type) {
      case 'start':
        return visit;
      case 'end':
        this.status = 'ended';
        return { type: 'end', nodeId: node.id, viaEdgeId };
      case 'decision': {
        const holds = evaluateCondition(parseCondition(node.condition ?? ''), this.env);
        const branch = holds ? 'true' : 'false';
        this.nextEdge = outgoing(this.diagram, node.id).find((e) => e.label === branch) ?? null;
        if (!this.nextEdge) {
          return this.fail('UNMAPPED_SCENARIO',
            `Cenário não mapeado: não existe a saída ${branch} neste losango`, node.id);
        }
        return { ...visit, branch };
      }
      case 'action':
        return this.executeAction(node, visit);
      default:
        throw new LangError('PARSE', `Elemento desconhecido: ${node.type}`);
    }
  }

  executeAction(node, visit) {
    const action = parseAction(node.verb, node.text);
    if (action.verb === 'receber') {
      const given = this.inputs[action.variable];
      const raw = typeof given === 'number' ? String(given) : given;
      if (typeof raw === 'string' && raw.trim() !== '') {
        const problem = inputProblem(raw);
        if (problem) throw new LangError('INVALID_INPUT', problem, { variable: action.variable });
        const value = inferInput(raw);
        this.env.set(action.variable, value);
        return { ...visit, assigned: { name: action.variable, value } };
      }
      this.status = 'waiting';
      this.pendingVariable = action.variable;
      return { type: 'ask', nodeId: node.id, viaEdgeId: visit.viaEdgeId, variable: action.variable };
    }
    const value = evaluate(action.expr, this.env);
    if (action.verb === 'calcular') {
      this.env.set(action.variable, value);
      return { ...visit, assigned: { name: action.variable, value } };
    }
    const output = formatValue(value);
    this.outputs.push(output);
    return { ...visit, output };
  }
}

function createRun(d, opts = {}) {
  return new Run(d, opts);
}

// --- engine/scenarios.js ---

// Roda um cenário sem animação e compara com o esperado.
// Resultado: { status: 'pass'|'fail'|'loop'|'error', outputs, error?, mismatches }
function runScenario(d, scenario) {
  const run = createRun(d, { inputs: scenario.inputs ?? {} });
  let final = null;
  while (!final) {
    const ev = run.step();
    if (ev.type === 'end' || ev.type === 'error') final = ev;
    if (ev.type === 'ask') {
      final = {
        type: 'error',
        code: 'MISSING_INPUT',
        message: `O cenário não tem valor para ${ev.variable}`,
        nodeId: ev.nodeId,
        variable: ev.variable,
      };
    }
  }

  const base = { outputs: [...run.outputs], mismatches: [] };
  if (final.type === 'error') {
    const { type, ...error } = final;
    return { ...base, status: final.code === 'STEP_LIMIT' || final.code === 'LOOP_LIMIT' ? 'loop' : 'error', error };
  }

  const got = run.outputs.map((o) => o.trim());
  const expected = (scenario.expectedOutputs ?? []).map((o) => String(o).trim());
  for (let i = 0; i < Math.min(got.length, expected.length); i++) {
    if (got[i] !== expected[i]) base.mismatches.push(`Esperava '${expected[i]}', saiu '${got[i]}'`);
  }
  if (got.length !== expected.length) {
    base.mismatches.push(`Esperava ${expected.length} saídas, saíram ${got.length}`);
  }
  return { ...base, status: base.mismatches.length === 0 ? 'pass' : 'fail' };
}


// Lê o projeto embutido num HTML da ferramenta.
const PROJECT_DATA = /<script id="diagram-data" type="application\/json">([\s\S]*?)<\/script>/;
function readProjectHtml(html) {
  const match = PROJECT_DATA.exec(String(html));
  if (!match || match[1].trim() === 'null') throw new Error('Este arquivo não é um projeto desta ferramenta');
  return deserializeProject(match[1]);
}

export { validate, hasErrors, runScenario, deserializeProject, serializeProject, readProjectHtml };
