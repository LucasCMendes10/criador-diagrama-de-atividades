import { createRun } from './interpreter.js';

// Roda um cenário sem animação e compara com o esperado.
// Resultado: { status: 'pass'|'fail'|'loop'|'error', outputs, endName, error?, mismatches }
export function runScenario(d, scenario) {
  const run = createRun(d, { inputs: scenario.inputs ?? {}, stepLimit: d.settings?.stepLimit });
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

  const base = { outputs: [...run.outputs], endName: null, mismatches: [] };
  if (final.type === 'error') {
    const { type, ...error } = final;
    return { ...base, status: final.code === 'STEP_LIMIT' ? 'loop' : 'error', error };
  }

  base.endName = final.name;
  const got = run.outputs.map((o) => o.trim());
  const expected = (scenario.expectedOutputs ?? []).map((o) => String(o).trim());
  for (let i = 0; i < Math.min(got.length, expected.length); i++) {
    if (got[i] !== expected[i]) base.mismatches.push(`Esperava '${expected[i]}', saiu '${got[i]}'`);
  }
  if (got.length !== expected.length) {
    base.mismatches.push(`Esperava ${expected.length} saídas, saíram ${got.length}`);
  }
  const expectedEnd = String(scenario.expectedEnd ?? '').trim();
  if (expectedEnd && expectedEnd !== (final.name ?? '').trim()) {
    base.mismatches.push(`Esperava terminar em '${expectedEnd}', terminou em '${final.name}'`);
  }
  return { ...base, status: base.mismatches.length === 0 ? 'pass' : 'fail' };
}
