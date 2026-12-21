import { LangError } from './errors.js';
import { tokenize } from './lexer.js';

const COMPARISON_OPS = ['=', '==', '!=', '<', '>', '<=', '>='];
const RESERVED_WORDS = ['e', 'ou'];
const VARIABLE_NAME = /^[A-Za-z_][A-Za-z0-9_]*$/;

const parseError = (message) => new LangError('PARSE', message);

export function isValidVariableName(name) {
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

export function parseExpression(src) {
  const parser = new Parser(src);
  if (parser.peek().type === 'eof') throw parseError('A conta está vazia');
  const expr = parser.additive();
  parser.expectEnd();
  return expr;
}

export function parseCondition(src) {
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

export function parseAction(verb, text = '') {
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

export function collectVariables(ast, into = new Set()) {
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
