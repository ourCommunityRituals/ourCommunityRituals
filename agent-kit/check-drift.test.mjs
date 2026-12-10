// Born-red tests for check-drift.mjs: identical passes; a changed, missing or extra-edited file fails.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cpSync, mkdirSync, mkdtempSync, rmSync, writeFileSync, appendFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const HERE = dirname(fileURLToPath(import.meta.url));
const KIT = join(HERE, 'policy-gate');
const CHECK = join(HERE, 'check-drift.mjs');

function withCopy(fn) {
  const dir = mkdtempSync(join(tmpdir(), 'kit-drift-'));
  try {
    cpSync(KIT, dir, { recursive: true });
    return fn(dir);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
const run = (dir) => spawnSync(process.execPath, [CHECK, '--vendored', dir], { encoding: 'utf8' });

test('an identical vendored copy passes', () => {
  withCopy((dir) => assert.equal(run(dir).status, 0));
});
test('one appended byte in the gate fails', () => {
  withCopy((dir) => {
    appendFileSync(join(dir, 'policy-gate.mjs'), '\n');
    const r = run(dir);
    assert.equal(r.status, 1);
    assert.match(r.stderr, /differs: policy-gate\.mjs/);
  });
});
test('a lowered lock count fails', () => {
  withCopy((dir) => {
    writeFileSync(join(dir, 'policy-gate.cases.lock.json'), '{}');
    assert.equal(run(dir).status, 1);
  });
});
test('a missing file fails', () => {
  withCopy((dir) => {
    rmSync(join(dir, 'policy-gate.test.mjs'));
    const r = run(dir);
    assert.equal(r.status, 1);
    assert.match(r.stderr, /missing: policy-gate\.test\.mjs/);
  });
});
test('a bad kit name or no folder is a usage error, not a pass', () => {
  assert.equal(spawnSync(process.execPath, [CHECK], { encoding: 'utf8' }).status, 2);
  assert.equal(spawnSync(process.execPath, [CHECK, '--vendored', '/tmp', '--kit', '../x'], { encoding: 'utf8' }).status, 2);
});
test('the hub kit folder is flat: a nested folder is refused, never skipped', async () => {
  const { compareKit } = await import('./check-drift.mjs');
  const hub = mkdtempSync(join(tmpdir(), 'kit-hub-'));
  try {
    mkdirSync(join(hub, 'nested'));
    assert.deepEqual(compareKit(hub, hub), ['nested folder not supported: nested']);
  } finally {
    rmSync(hub, { recursive: true, force: true });
  }
});
