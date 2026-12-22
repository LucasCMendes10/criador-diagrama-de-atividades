// Valores da linguagem: { type: 'number', value } ou { type: 'text', value }.

const NUMBER_INPUT = /^-?\d+(\.\d+)?$/;

// Converte o que o aluno digitou num Value: número (só com ponto) ou texto.
export function inferInput(raw) {
  const trimmed = String(raw ?? '').trim();
  if (NUMBER_INPUT.test(trimmed)) return { type: 'number', value: Number(trimmed) };
  return { type: 'text', value: trimmed };
}

const COMMA_NUMBER_INPUT = /^-?\d+,\d+$/;

// Problema no valor digitado (só ponto vale como decimal), ou null se estiver ok.
export function inputProblem(raw) {
  const trimmed = String(raw ?? '').trim();
  if (COMMA_NUMBER_INPUT.test(trimmed)) {
    return `Para decimais, use ponto: ${trimmed.replace(',', '.')} em vez de ${trimmed}`;
  }
  return null;
}

// Resposta digitada na janela de valor durante a execução: vazia não vale.
export function askProblem(raw) {
  if (!String(raw ?? '').trim()) return 'Digite um valor para continuar';
  return inputProblem(raw);
}

// Texto de um Value como o aluno vê: números com no máximo 10 casas, sem zeros à direita.
export function formatValue(v) {
  if (v.type === 'number') return String(Number(v.value.toFixed(10)));
  return v.value;
}
