import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync, execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));

test('testes em Python da montagem do plugin passam', () => {
  execFileSync(process.execPath, ['build.mjs'], { cwd: root });
  const r = spawnSync('python3', ['-m', 'unittest', 'discover', '-s', 'tests/plugin', '-p', 'test_*.py'], { cwd: root, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
});
