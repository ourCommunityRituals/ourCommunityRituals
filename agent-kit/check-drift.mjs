#!/usr/bin/env node
// Drift check for the shared agent kit.
//
//   node <hub>/agent-kit/check-drift.mjs --vendored <dir> [--kit policy-gate]
//
// Compares every file the hub's kit folder ships (except this tooling) with the copy in <dir>,
// byte for byte. A repo's CI runs it against the hub checkout staged at the commit named in
// `.ocr-hub-ref`, so a vendored copy can never silently differ from the hub's. Exit 0 = identical;
// 1 = a file differs or is missing (the names are printed, never contents); 2 = bad usage.

import { createHash } from 'node:crypto';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// Tooling that lives only in the hub and is not vendored.
const HUB_ONLY = new Set(['README.md']);

export function compareKit(hubDir, vendoredDir) {
  const problems = [];
  for (const name of readdirSync(hubDir).sort()) {
    if (HUB_ONLY.has(name)) continue;
    // Flat folders only. A nested folder would need a recursive compare, so refuse rather than skip it.
    if (statSync(join(hubDir, name)).isDirectory()) {
      problems.push(`nested folder not supported: ${name}`);
      continue;
    }
    const theirs = join(vendoredDir, name);
    if (!existsSync(theirs)) {
      problems.push(`missing: ${name}`);
      continue;
    }
    const sum = (p) => createHash('sha256').update(readFileSync(p)).digest('hex');
    if (sum(join(hubDir, name)) !== sum(theirs)) problems.push(`differs: ${name}`);
  }
  return problems;
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const args = process.argv.slice(2);
  const get = (flag, dflt) => (args.includes(flag) ? args[args.indexOf(flag) + 1] : dflt);
  const vendored = get('--vendored');
  const kit = get('--kit', 'policy-gate');
  if (!vendored || !/^[a-z-]+$/.test(kit)) {
    console.error('usage: check-drift.mjs --vendored <dir> [--kit policy-gate]');
    process.exit(2);
  }
  const hubDir = join(dirname(fileURLToPath(import.meta.url)), kit);
  if (!existsSync(hubDir)) {
    console.error(`::error::no such kit in the hub: ${kit}`);
    process.exit(2);
  }
  const problems = compareKit(hubDir, resolve(vendored));
  for (const p of problems) console.error(`::error::agent-kit drift: ${p}`);
  if (problems.length === 0) console.log(`agent-kit/${kit}: vendored copy is identical to the hub's.`);
  process.exit(problems.length ? 1 : 0);
}
