// Valores da linguagem: { type: 'number', value } ou { type: 'text', value }.

const NUMBER_INPUT = /^-?\d+(\.\d+)?$/;

// Converte o que o aluno digitou num Value: número (só com ponto) ou texto.
export function inferInput(raw) {
  const trimmed = String(raw ?? '').trim();
  if (NUMBER_INPUT.test(trimmed)) return { type: 'number', value: Number(trimmed) };
  return { type: 'text', value: trimmed };
}

// Texto de um Value como o aluno vê: números com no máximo 10 casas, sem zeros à direita.
export function formatValue(v) {
  if (v.type === 'number') return String(Number(v.value.toFixed(10)));
  return v.value;
}
