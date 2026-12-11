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
import { existsSync, lstatSync, readFileSync, readdirSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// Tooling that lives only in the hub and is not vendored.
const HUB_ONLY = new Set(['README.md']);

export function compareKit(hubDir, vendoredDir) {
  const problems = [];
  const sum = (p) => createHash('sha256').update(readFileSync(p)).digest('hex');
  // Fail closed: a kit folder or a vendored folder that is missing, empty or a link is a problem, never a pass.
  if (!existsSync(vendoredDir) || !lstatSync(vendoredDir).isDirectory()) return [`vendored folder missing or not a folder: ${vendoredDir}`];
  if (lstatSync(hubDir).isSymbolicLink()) return ['kit folder is a symlink'];
  const names = readdirSync(hubDir).sort().filter((n) => !HUB_ONLY.has(n));
  if (names.length === 0) return ['kit folder has no files to compare'];
  for (const name of names) {
    const mine = join(hubDir, name);
    const info = lstatSync(mine);
    if (info.isSymbolicLink()) {
      problems.push(`symlink refused: ${name}`);
      continue;
    }
    // Flat folders only. A nested folder would need a recursive compare, so refuse rather than skip it.
    if (info.isDirectory()) {
      problems.push(`nested folder not supported: ${name}`);
      continue;
    }
    const theirs = join(vendoredDir, name);
    if (!existsSync(theirs)) {
      problems.push(`missing: ${name}`);
      continue;
    }
    if (lstatSync(theirs).isSymbolicLink()) {
      problems.push(`symlink refused: ${name}`);
      continue;
    }
    if (sum(mine) !== sum(theirs)) problems.push(`differs: ${name}`);
  }
  return problems;
}

const isMain = process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1];
if (isMain) {
  const args = process.argv.slice(2);
  const get = (flag, dflt) => (args.includes(flag) ? args[args.indexOf(flag) + 1] : dflt);
  const vendored = get('--vendored');
  const kit = get('--kit', 'policy-gate');
  // One strict form per root: `policy-gate` (under agent-kit/) or `ci-kit/<name>`. No dots, no extra slashes.
  if (!vendored || !/^(?:ci-kit\/)?[a-z][a-z-]*$/.test(kit)) {
    console.error('usage: check-drift.mjs --vendored <dir> [--kit policy-gate | --kit ci-kit/<name>]');
    process.exit(2);
  }
  const here = dirname(fileURLToPath(import.meta.url));
  const hubDir = kit.startsWith('ci-kit/') ? join(here, '..', kit) : join(here, kit);
  if (!existsSync(hubDir)) {
    console.error(`::error::no such kit in the hub: ${kit}`);
    process.exit(2);
  }
  const problems = compareKit(hubDir, resolve(vendored));
  for (const p of problems) console.error(`::error::kit drift: ${p}`);
  if (problems.length === 0) console.log(`${kit}: vendored copy is identical to the hub's.`);
  process.exit(problems.length ? 1 : 0);
}
