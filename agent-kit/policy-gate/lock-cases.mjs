#!/usr/bin/env node
// Ratchet for the policy gate's must-block cases (hub copy).
//
//   node agent-kit/policy-gate/lock-cases.mjs --check   # fail if a rule has fewer cases than locked
//   node agent-kit/policy-gate/lock-cases.mjs --write   # record counts (run only after ADDING cases)
//
// Adapted from ourSharedEvents scripts/hardening/lock-hook-cases.mjs: only the file locations change
// (the suite and lock sit beside this script). Counts only go down on purpose, with Jon's sign-off.

import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const SUITE = join(HERE, 'policy-gate.test.mjs');
const LOCK = join(HERE, 'policy-gate.cases.lock.json');

export function mustBlockCounts(src) {
  const start = src.indexOf('const MUST_BLOCK = [');
  const end = src.indexOf('const MUST_ALLOW = [');
  // comments do not count: a case wrapped in /* */ or // is not a case
  const section = src
    .slice(start, end)
    .replace(/\/\*[\s\S]*?\*\//g, '')
    .replace(/^\s*\/\/.*$/gm, '');
  const counts = {};
  for (const m of section.matchAll(/^\s*\[\s*['"]([a-z0-9-]+)['"],/gm)) {
    counts[m[1]] = (counts[m[1]] ?? 0) + 1;
  }
  return Object.fromEntries(Object.entries(counts).sort(([a], [b]) => a.localeCompare(b)));
}

function suiteTestCount() {
  const r = spawnSync(process.execPath, ['--test', '--test-reporter=spec', SUITE], {
    encoding: 'utf8',
    maxBuffer: 64 * 1024 * 1024,
  });
  return Number((r.stdout.match(/ℹ tests (\d+)/) ?? [])[1] ?? NaN);
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const mode = process.argv[2];
  const now = mustBlockCounts(readFileSync(SUITE, 'utf8'));
  if (mode === '--write') {
    const tests = suiteTestCount();
    writeFileSync(LOCK, JSON.stringify({ tests, mustBlock: now }, null, 2) + '\n');
    console.log(`locked ${Object.keys(now).length} rules, ${tests} tests`);
  } else if (mode === '--check') {
    const lock = JSON.parse(readFileSync(LOCK, 'utf8'));
    const fewer = Object.entries(lock.mustBlock).filter(([rule, n]) => (now[rule] ?? 0) < n);
    for (const [rule, n] of fewer)
      console.error(`${rule}: ${now[rule] ?? 0} must-block case(s), locked ${n}`);
    process.exit(fewer.length ? 1 : 0);
  } else {
    console.error('usage: lock-cases.mjs --check | --write');
    process.exit(2);
  }
}
