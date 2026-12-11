// Born-red tests for the hub's reusable workflows (design-system-check, docs-ci).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, chmodSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';
import { reusableProblems, stepScript } from './lib.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const read = (f) => readFileSync(join(ROOT, '.github', 'workflows', f), 'utf8');
const DS = read('design-system-check.reusable.yml');
const DOCS = read('docs-ci.reusable.yml');
const OK = 'a'.repeat(40);

test('both real reusable workflows pass the guard', () => {
  assert.deepEqual(reusableProblems(DS, { secretsAllowed: ['OCR_HUB_READ'] }), []);
  assert.deepEqual(reusableProblems(DOCS), []);
});

test('guard turns red on each forbidden change', () => {
  const bad = (text, opts) => reusableProblems(text, opts).length > 0;
  assert.ok(bad(DOCS.replace('workflow_call:', 'workflow_call:\n  pull_request:')), 'extra trigger');
  assert.ok(bad(DOCS.replace('workflow_call:', 'pull_request_target:')), 'pull_request_target');
  assert.ok(bad(DOCS.replace('contents: read\n\ndefaults', 'contents: write\n\ndefaults')), 'write permission');
  assert.ok(bad(DOCS.replace('actions/checkout@3d3c42e5aac5ba805825da76410c181273ba90b1', 'actions/checkout@v4')), 'tag pin');
  assert.ok(bad(DS, {}), 'undeclared secret');
  assert.ok(bad(DS.replace('node hub/packages/ui', 'echo ${{ secrets.OCR_HUB_READ }}; node hub/packages/ui'), { secretsAllowed: ['OCR_HUB_READ'] }), 'secret in run');
  assert.ok(bad(DS.replace('jobs:', 'env:\n  X: ${{ secrets.OCR_HUB_READ }}\njobs:'), { secretsAllowed: ['OCR_HUB_READ'] }), 'workflow-level secret');
});

// Run the real pin step against a fake curl and a fake spoke.
function runPinStep({ hubRef, callerRef, status, lower = false }) {
  const dir = mkdtempSync(join(tmpdir(), 'pins-'));
  mkdirSync(join(dir, 'spoke', '.github', 'workflows'), { recursive: true });
  mkdirSync(join(dir, 'bin'));
  writeFileSync(
    join(dir, 'spoke', '.github', 'workflows', 'dsc.yml'),
    `jobs:\n  x:\n    uses: ${lower ? 'ourcommunityrituals/ourcommunityrituals' : 'ourCommunityRituals/ourCommunityRituals'}/.github/workflows/design-system-check.reusable.yml@${callerRef} # main\n`,
  );
  writeFileSync(join(dir, 'bin', 'curl'), `#!/bin/sh\necho '{"status":"${status}"}'\n`);
  chmodSync(join(dir, 'bin', 'curl'), 0o755);
  const script = stepScript(DS, 'Pins are full SHAs on hub main');
  return spawnSync('bash', ['-eo', 'pipefail', '-c', script], {
    cwd: dir,
    env: { PATH: `${join(dir, 'bin')}:${process.env.PATH}`, OCR_HUB_READ: 'x', HUB_REF: hubRef },
    encoding: 'utf8',
  });
}

test('pin step passes when both pins are full shas on main', () => {
  assert.equal(runPinStep({ hubRef: OK, callerRef: OK, status: 'ahead' }).status, 0);
  assert.equal(runPinStep({ hubRef: OK, callerRef: OK, status: 'identical' }).status, 0);
});

test('pin step fails on a tag or branch caller reference', () => {
  const r = runPinStep({ hubRef: OK, callerRef: 'main', status: 'ahead' });
  assert.notEqual(r.status, 0);
  assert.match(r.stdout, /not a full 40-character commit SHA/);
});

test('pin step catches a lower-case caller reference', () => {
  const dir = runPinStep({ hubRef: OK, callerRef: 'main', status: 'ahead', lower: true });
  assert.notEqual(dir.status, 0);
});

test('pin step fails on a short caller sha', () => {
  assert.notEqual(runPinStep({ hubRef: OK, callerRef: 'abc1234', status: 'ahead' }).status, 0);
});

test('pin step fails when a commit is not on hub main', () => {
  for (const status of ['diverged', 'behind', 'unknown']) {
    const r = runPinStep({ hubRef: OK, callerRef: OK, status });
    assert.notEqual(r.status, 0, status);
    assert.match(r.stdout, /not on hub main/);
  }
});

test('pin step fails when .ocr-hub-ref is not a full sha', () => {
  assert.notEqual(runPinStep({ hubRef: 'main', callerRef: OK, status: 'ahead' }).status, 0);
});

test('base baseline read: only 404 is allowed to skip the comparison', () => {
  const run = stepScript(DS, 'Check this repo carries no design of its own');
  assert.match(run, /\[ "\$code" != "404" \]/);
  assert.doesNotMatch(run, /curl -f/);
});
