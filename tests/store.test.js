import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createStore } from '../src/ui/store.js';
import { createProject } from '../src/model/project.js';

test('replace com projeto quebrado não troca o projeto atual', () => {
  const store = createStore(createProject());
  const before = store.project;
  const broken = createProject();
  broken.tabs[0].edges.push(null);
  const reasons = [];
  store.subscribe((r) => reasons.push(r));
  assert.throws(() => store.replace(broken));
  assert.equal(store.project, before);
  assert.deepEqual(reasons, []);
});
