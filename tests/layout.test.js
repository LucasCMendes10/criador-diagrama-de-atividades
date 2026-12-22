import { test } from 'node:test';
import assert from 'node:assert/strict';
import { clampPanelWidth } from '../src/ui/layout.js';

test('clampPanelWidth respeita mínimo, máximo e janela pequena', () => {
  assert.equal(clampPanelWidth(100, 1920), 280);
  assert.equal(clampPanelWidth(900, 1920), 640);
  assert.equal(clampPanelWidth(500, 800), 480);
  assert.equal(clampPanelWidth(400, 1920), 400);
  assert.equal(clampPanelWidth(NaN, 1920), 340);
});
