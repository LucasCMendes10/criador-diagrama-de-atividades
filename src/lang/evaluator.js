import { LangError } from './errors.js';
import { formatValue } from './values.js';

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

export function evaluate(expr, env) {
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

export function evaluateCondition(cond, env) {
  switch (cond.kind) {
    case 'and': return evaluateCondition(cond.left, env) && evaluateCondition(cond.right, env);
    case 'or': return evaluateCondition(cond.left, env) || evaluateCondition(cond.right, env);
    case 'compare': return compare(cond.op, evaluate(cond.left, env), evaluate(cond.right, env));
    default: throw new LangError('PARSE', 'Condição inválida');
  }
}
