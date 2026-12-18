// Erro da linguagem do aluno (análise ou execução). `code` identifica o tipo;
// campos extras (nodeId, variable...) são copiados para a instância.
export class LangError extends Error {
  constructor(code, message, extra = {}) {
    super(message);
    this.name = 'LangError';
    this.code = code;
    Object.assign(this, extra);
  }
}
