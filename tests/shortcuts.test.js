import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isTextEntry } from '../src/ui/clipboard.js';

const el = (tagName, type, extra = {}) => ({ tagName, type, isContentEditable: false, ...extra });

test('isTextEntry: só campos onde se digita texto', () => {
  assert.equal(isTextEntry(el('INPUT', 'text')), true);
  assert.equal(isTextEntry(el('INPUT', 'number')), true);
  assert.equal(isTextEntry(el('TEXTAREA')), true);
  assert.equal(isTextEntry(el('DIV', undefined, { isContentEditable: true })), true);
  assert.equal(isTextEntry(el('INPUT', 'checkbox')), false);
  assert.equal(isTextEntry(el('INPUT', 'range')), false);
  assert.equal(isTextEntry(el('BUTTON')), false);
  assert.equal(isTextEntry(el('SELECT')), false);
  assert.equal(isTextEntry(null), false);
});
