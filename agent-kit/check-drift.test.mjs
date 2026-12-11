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

// ---- ci-kit forms and fail-closed cases (Jon's conditions, 11 Dec 2026) ----
import { symlinkSync } from 'node:fs';
const CI_KIT = join(HERE, '..', 'ci-kit');
const runKit = (kit, dir) => spawnSync(process.execPath, [CHECK, '--kit', kit, '--vendored', dir], { encoding: 'utf8' });
const tmp = () => mkdtempSync(join(tmpdir(), 'ci-kit-drift-'));

test('ci-kit/<name> passes against an identical copy, fails on one changed byte', () => {
  const dir = tmp();
  try {
    cpSync(join(CI_KIT, 'pragma-audit'), dir, { recursive: true });
    assert.equal(runKit('ci-kit/pragma-audit', dir).status, 0);
    appendFileSync(join(dir, 'pragma_audit.py'), '\n');
    const r = runKit('ci-kit/pragma-audit', dir);
    assert.equal(r.status, 1);
    assert.match(r.stderr, /differs: pragma_audit\.py/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('kit names that escape or bend the path are usage errors', () => {
  for (const kit of ['ci-kit/../agent-kit', 'ci-kit/a/b', 'ci-kit/', 'ci-kit/Up', '/etc', '../ci-kit/brain-pin', 'ci-kit//x', 'ci-kit/a.b']) {
    assert.equal(runKit(kit, '/tmp').status, 2, kit);
  }
});

test('a symlink in the vendored copy is refused, never followed', () => {
  const dir = tmp();
  try {
    symlinkSync(join(CI_KIT, 'brain-pin', 'brain-pin.sh'), join(dir, 'brain-pin.sh'));
    const r = runKit('ci-kit/brain-pin', dir);
    assert.equal(r.status, 1);
    assert.match(r.stderr, /symlink refused: brain-pin\.sh/);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

test('a symlink inside the hub kit folder is refused', async () => {
  const { compareKit } = await import('./check-drift.mjs');
  const hub = tmp();
  const vend = tmp();
  try {
    writeFileSync(join(vend, 'real'), 'x');
    symlinkSync(join(vend, 'real'), join(hub, 'link'));
    assert.deepEqual(compareKit(hub, vend), ['symlink refused: link']);
  } finally {
    rmSync(hub, { recursive: true, force: true });
    rmSync(vend, { recursive: true, force: true });
  }
});

test('an empty kit folder or a missing vendored folder fails closed', async () => {
  const { compareKit } = await import('./check-drift.mjs');
  const hub = tmp();
  const vend = tmp();
  try {
    assert.deepEqual(compareKit(hub, vend), ['kit folder has no files to compare']);
    writeFileSync(join(hub, 'a'), 'x');
    assert.match(compareKit(hub, join(vend, 'nope'))[0], /vendored folder missing/);
  } finally {
    rmSync(hub, { recursive: true, force: true });
    rmSync(vend, { recursive: true, force: true });
  }
});

test('source.lock.json: every ci-kit file is locked at its sha256, and nothing else is in the kit', async () => {
  const { createHash } = await import('node:crypto');
  const { readFileSync, readdirSync } = await import('node:fs');
  const lock = JSON.parse(readFileSync(join(CI_KIT, 'source.lock.json'), 'utf8'));
  const onDisk = [];
  for (const d of readdirSync(CI_KIT, { withFileTypes: true })) {
    if (d.isDirectory()) for (const f of readdirSync(join(CI_KIT, d.name))) onDisk.push(`ci-kit/${d.name}/${f}`);
  }
  assert.deepEqual(Object.keys(lock.files).sort(), onDisk.sort());
  for (const [path, meta] of Object.entries(lock.files)) {
    const got = createHash('sha256').update(readFileSync(join(HERE, '..', path))).digest('hex');
    assert.equal(got, meta.sha256, path);
  }
});
