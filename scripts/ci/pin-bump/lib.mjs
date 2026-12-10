// Decisions for the weekly hub-pin bump bot. Pure functions: no network, no file writes, no logging of
// secrets. run.mjs does the I/O. Design and limits: README.md here (Jon's ten requirements).
import { createSign } from 'node:crypto';

export const BOT_BRANCH = 'bot/hub-pin-bump';
export const PIN_FILE = '.ocr-hub-ref';
// Hub paths a spoke consumes. A bump with no change under these opens nothing.
export const CONSUMED_PATHS = ['packages/ui/', 'packages/tokens/', 'agent-kit/'];
// The private findings repo never gets the app.
export const EXCLUDED_REPOS = ['ocr-security'];

const FULL_SHA = /^[0-9a-f]{40}$/;

export function isRelevant(files) {
  return files.some((f) => CONSUMED_PATHS.some((p) => f.startsWith(p)));
}

// The one path the bot may write.
export function allowedWrite(path) {
  return path === PIN_FILE;
}

export function buildFiles({ target }) {
  if (typeof target !== 'string' || !FULL_SHA.test(target)) {
    throw new Error('target must be a full commit sha (40 hex characters)');
  }
  const files = [{ path: PIN_FILE, content: `${target}\n` }];
  for (const f of files) if (!allowedWrite(f.path)) throw new Error(`refusing to write ${f.path}`);
  return files;
}

// compare = GitHub compare of pin...hub main: { status, commits: [sha oldest first], files: [paths] }.
// gateCommits = the set of shas in that range that touched agent-kit/policy-gate.
export function planBump({ spoke, compare, maxStep, gateCommits = new Set() }) {
  const behind = compare.commits.length;
  if (compare.status === 'identical' || behind === 0) {
    return { action: 'none', reason: 'pin is current', behind: 0 };
  }
  if (compare.status !== 'ahead') {
    return { action: 'skip', reason: 'pin is not an ancestor of hub main', behind };
  }
  if (!isRelevant(compare.files)) {
    return { action: 'none', reason: 'no consumed hub path changed', behind };
  }
  const stepEnd = Math.min(maxStep, behind);
  const firstGate = compare.commits.findIndex((c) => gateCommits.has(c));
  let target = compare.commits[stepEnd - 1];
  let gateChanged = false;
  if (firstGate >= 0 && firstGate < stepEnd) {
    if (firstGate > 0) target = compare.commits[firstGate - 1];
    else gateChanged = true;
  }
  const taken = compare.commits.indexOf(target) + 1;
  return { action: 'pr', repo: spoke.repo, target, behind, remaining: behind - taken, gateChanged };
}

// After the push the PR must change exactly one line of the pin file and nothing else.
export function verifyOneLine(prFiles) {
  return (
    prFiles.length === 1 &&
    prFiles[0].filename === PIN_FILE &&
    prFiles[0].additions === 1 &&
    prFiles[0].deletions === 1
  );
}

export function stalenessReport(rows, limit) {
  const over = rows.filter((r) => r.behind != null && r.behind > limit).map((r) => r.repo);
  const unpinned = rows.filter((r) => r.behind == null).map((r) => r.repo);
  const lines = rows.map((r) =>
    r.behind == null ? `${r.repo}: no readable pin` : `${r.repo}: ${r.behind} commits behind hub main`,
  );
  return { over, unpinned, lines };
}

export function tokenRequestBody(repos) {
  if (!repos.length) throw new Error('need at least one repository');
  for (const r of repos) {
    if (EXCLUDED_REPOS.includes(r)) throw new Error(`${r} is never installed on the bump app`);
  }
  return {
    repositories: [...repos],
    permissions: { contents: 'write', pull_requests: 'write', metadata: 'read' },
  };
}

// RS256 JWT for the GitHub App, ten minutes at most. Never logged.
export function signJwt(appId, privateKeyPem, nowSeconds = Math.floor(Date.now() / 1000)) {
  const enc = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const head = enc({ alg: 'RS256', typ: 'JWT' });
  const body = enc({ iat: nowSeconds - 60, exp: nowSeconds + 540, iss: String(appId) });
  const sig = createSign('RSA-SHA256').update(`${head}.${body}`).sign(privateKeyPem).toString('base64url');
  return `${head}.${body}.${sig}`;
}

// Repo and old/new sha only, by construction.
export function logLine({ repo, from, to }) {
  return `${repo} ${from} -> ${to}`;
}

export function prTitle({ target, files }) {
  const ci = files.some((f) => f.startsWith('.github/'));
  return `Bump the hub pin to ${target.slice(0, 7)}${ci ? ' (range touches CI)' : ''}`;
}

export function prBody({ repo, pin, target, behind, remaining, gateChanged = false, files }) {
  return [
    `Draft. Moves \`.ocr-hub-ref\` in ${repo} from \`${pin.slice(0, 7)}\` to \`${target.slice(0, 7)}\` (one line). The repo is ${behind} hub commits behind; ${remaining} commits still to go after this step.`,
    '',
    `Hub changes in the range that this repo consumes: ${files.filter((f) => CONSUMED_PATHS.some((p) => f.startsWith(p))).slice(0, 40).map((f) => `\`${f}\``).join(', ') || 'none'}.`,
    gateChanged
      ? '\n**The policy gate changed in this range: human vendoring PR needed.** The drift check will be red until a person refreshes the vendored copy; the bot never writes it.\n'
      : '',
    'Congruence check:',
    '1. Invariants untouched.',
    '2. Existing tests unchanged; this repo\'s CI runs on this PR.',
    '3. Docs match code (no docs changed).',
    '4. Weakened: none. No required check removed or loosened.',
    '5. Reporting formats only added to.',
    '6. Brain copy: no change.',
    '',
    'Opened by the weekly bump bot. It never merges, approves or enables auto-merge. Matt merges after the design check and the drift check are green.',
  ].join('\n');
}

// The workflow must stay a trusted, schedule-and-dispatch-only job. Returns a list of problems.
export function workflowProblems(text) {
  const problems = [];
  if (/^\s*pull_request(_target)?\s*:/m.test(text)) problems.push('has a pull_request trigger');
  if (!/^\s*schedule\s*:/m.test(text)) problems.push('no schedule trigger');
  if (!/^\s*workflow_dispatch\s*:/m.test(text)) problems.push('no workflow_dispatch trigger');
  const top = text.match(/^permissions:\n((?: {2}.+\n)+)/m);
  if (!top) problems.push('no top-level permissions block');
  else if (top[1].trim() !== 'contents: read') problems.push('default token must be contents: read only');
  if (/:\s*write\b/.test(text)) problems.push('a write permission appears');
  if (!/^\s*environment:\s*pin-bot\s*$/m.test(text)) problems.push('job is not in the pin-bot environment');
  for (const m of text.matchAll(/^\s*-?\s*uses:\s*(\S+)/gm)) {
    if (!/@[0-9a-f]{40}\b/.test(m[1])) problems.push(`action not pinned by sha: ${m[1]}`);
  }
  return problems;
}
