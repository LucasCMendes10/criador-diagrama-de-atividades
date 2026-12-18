import { LangError } from './errors.js';

// Tokens: { type: 'num'|'text'|'ident'|'op'|'lparen'|'rparen'|'and'|'or'|'eof', value, pos }

const LEX_DIGIT = /[0-9]/;
const LEX_WORD_START = /[\p{L}_]/u;
const LEX_WORD_PART = /[\p{L}\p{N}_]/u;
const LEX_ASCII_WORD = /^[A-Za-z_][A-Za-z0-9_]*$/;
const LEX_TWO_CHAR_OPS = ['==', '!=', '<=', '>='];
const LEX_ONE_CHAR_OPS = '=<>+-*/%';

const lexError = (message, pos) => new LangError('PARSE', message, { pos });

export function tokenize(src) {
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
