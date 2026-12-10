// Born-red tests for the weekly pin-bump bot's decisions (pure functions, no network).
// Requirements: Jon's ten (hub-bump bot design), Matt's "take the secure approach" (10 Dec 2026).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { generateKeyPairSync, createVerify } from 'node:crypto';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  BOT_BRANCH,
  CONSUMED_PATHS,
  EXCLUDED_REPOS,
  allowedWrite,
  buildFiles,
  isBotOwned,
  isRelevant,
  logLine,
  planBump,
  preflightProblem,
  prBody,
  prTitle,
  signJwt,
  stalenessReport,
  tokenRequestBody,
  verifyOneLine,
  workflowProblems,
} from './lib.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const sha = (n) => String(n).padStart(40, '0');
// files are attributed to the FIRST commit unless commitFiles says otherwise
const cmp = (n, files, status = 'ahead', commitFiles) => ({
  status,
  commits: Array.from({ length: n }, (_, i) => sha(i + 1)),
  files,
  commitFiles: commitFiles ?? { [sha(1)]: files },
});
const spoke = { repo: 'ourAirwaves' };
const UI = ['packages/ui/a.ts'];

test('only files a spoke consumes make a bump relevant', () => {
  assert.equal(isRelevant(['packages/flags/src/x.ts', 'README.md']), false);
  assert.equal(isRelevant(['packages/ui/src/button.ts']), true);
  assert.equal(isRelevant(['packages/tokens/src/colors.ts']), true);
  assert.equal(isRelevant(['agent-kit/policy-gate/policy-gate.mjs']), true);
  assert.ok(CONSUMED_PATHS.every((p) => p.endsWith('/')));
  assert.equal(isRelevant(['packages/ui-extras/a.ts', 'agent-kit-notes.md']), false);
});

test('up to date, diverged and unrelated changes open nothing', () => {
  assert.equal(planBump({ spoke, compare: cmp(0, [], 'identical'), maxStep: 25 }).action, 'none');
  const diverged = planBump({ spoke, compare: cmp(3, UI, 'diverged'), maxStep: 25 });
  assert.equal(diverged.action, 'skip');
  assert.match(diverged.reason, /not an ancestor/);
  const quiet = planBump({ spoke, compare: cmp(9, ['packages/flags/a.ts']), maxStep: 25 });
  assert.equal(quiet.action, 'none');
  assert.equal(quiet.behind, 9);
});

test('a small gap bumps to the newest commit', () => {
  const p = planBump({ spoke, compare: cmp(7, UI), maxStep: 25 });
  assert.equal(p.action, 'pr');
  assert.equal(p.target, sha(7));
  assert.equal(p.remaining, 0);
});

test('a big gap is closed in steps: never more than maxStep commits ahead', () => {
  const p = planBump({ spoke, compare: cmp(65, UI), maxStep: 25 });
  assert.equal(p.target, sha(25));
  assert.equal(p.remaining, 40);
});

test('a gate change in the range: stop on the commit before it, never cross it', () => {
  const p = planBump({ spoke, compare: cmp(30, UI), maxStep: 25, gateCommits: new Set([sha(11)]) });
  assert.equal(p.target, sha(10));
  assert.equal(p.gateChanged, false);
  // a gate change beyond this step does not matter yet
  const far = planBump({ spoke, compare: cmp(30, UI), maxStep: 25, gateCommits: new Set([sha(28)]) });
  assert.equal(far.target, sha(25));
  assert.equal(far.gateChanged, false);
});

test('when the first commit after the pin changes the gate, the PR is exactly that commit and says so', () => {
  const p = planBump({ spoke, compare: cmp(4, UI), maxStep: 25, gateCommits: new Set([sha(1)]) });
  assert.equal(p.action, 'pr');
  assert.equal(p.target, sha(1));
  assert.equal(p.remaining, 3);
  assert.equal(p.gateChanged, true);
  // a second gate change inside the same step is never swept in
  const two = planBump({ spoke, compare: cmp(9, UI), maxStep: 25, gateCommits: new Set([sha(1), sha(3)]) });
  assert.equal(two.target, sha(1));
  assert.match(prBody({ repo: 'ourAirwaves', pin: sha(0), ...p, files: UI }), /human vendoring PR needed/);
});

test('a range the compare API cut off is reported, never planned', () => {
  const cut = planBump({ spoke, compare: { ...cmp(250, UI), truncated: true, total: 400 }, maxStep: 25 });
  assert.equal(cut.action, 'skip');
  assert.match(cut.reason, /step by hand/);
  assert.equal(cut.behind, 400);
});

test('relevance is judged on the step itself, and an empty step is skipped past, never stuck', () => {
  const other = ['packages/flags/x.ts'];
  // consumed change only at commit 40 of 60: the step stretches to include it
  const late = planBump({ spoke, compare: cmp(60, [...other, ...UI], 'ahead', { [sha(1)]: other, [sha(40)]: UI }), maxStep: 25 });
  assert.equal(late.action, 'pr');
  assert.equal(late.target, sha(40));
  // consumed change only beyond what the files of this step show: nothing to open
  const none = planBump({ spoke, compare: cmp(60, other, 'ahead', { [sha(1)]: other }), maxStep: 25 });
  assert.equal(none.action, 'none');
});

test('an existing bump branch is the bot\'s own only if the app signed its tip', () => {
  const tip = {
    message: 'Bump the hub pin to abc1234',
    committer: { name: 'pin-bot[bot]', email: '777+pin-bot[bot]@users.noreply.github.com' },
    verification: { verified: true },
  };
  assert.equal(isBotOwned(tip, 'pin-bot', 777), true);
  assert.equal(isBotOwned({ ...tip, verification: { verified: false } }, 'pin-bot', 777), false);
  assert.equal(isBotOwned({ ...tip, committer: { ...tip.committer, name: 'someone' } }, 'pin-bot', 777), false);
  // a person copying the bot's name but not its account id
  assert.equal(isBotOwned({ ...tip, committer: { ...tip.committer, email: 'me@example.org' } }, 'pin-bot', 777), false);
  assert.equal(isBotOwned(tip, 'pin-bot', 778), false);
  assert.equal(isBotOwned({ ...tip, message: 'anything' }, 'pin-bot', 777), false);
  assert.equal(isBotOwned({ message: 'Bump the hub pin to x' }, 'pin-bot', 777), false);
});

test('the bot may write exactly one path: .ocr-hub-ref', () => {
  assert.equal(allowedWrite('.ocr-hub-ref'), true);
  for (const bad of [
    '.claude/hooks/policy-gate.mjs',
    '.ocr-design-check.json',
    'CLAUDE.md',
    'SKILL.md',
    '.github/CODEOWNERS',
    '.github/workflows/ci.yml',
    '.secrets.baseline',
    'docs/OCR_VISION.md',
    '.claude/settings.json',
    '../.ocr-hub-ref',
    './.ocr-hub-ref/x',
    '/etc/passwd',
  ]) {
    assert.equal(allowedWrite(bad), false, bad);
  }
});

test('buildFiles writes only the pin line, to a full commit sha', () => {
  assert.deepEqual(buildFiles({ target: sha(5) }), [{ path: '.ocr-hub-ref', content: `${sha(5)}\n` }]);
  for (const bad of ['main', 'latest', 'v1.2.3', sha(5).slice(1), `${sha(5)}\nextra`, 'HEAD~1']) {
    assert.throws(() => buildFiles({ target: bad }), /full commit sha/, bad);
  }
});

test('after the push the PR diff must be exactly one changed line in .ocr-hub-ref', () => {
  const ok = [{ filename: '.ocr-hub-ref', additions: 1, deletions: 1, changes: 2, status: 'modified' }];
  assert.equal(verifyOneLine(ok), true);
  assert.equal(verifyOneLine([]), false);
  assert.equal(verifyOneLine([{ ...ok[0], additions: 2 }]), false);
  assert.equal(verifyOneLine([...ok, { filename: '.github/workflows/x.yml', additions: 1, deletions: 0 }]), false);
  assert.equal(verifyOneLine([{ ...ok[0], filename: 'CLAUDE.md' }]), false);
});

test('the staleness report names every spoke more than N commits behind', () => {
  const rows = [
    { repo: 'ourAirwaves', behind: 3 },
    { repo: 'ourSharedGames', behind: 65 },
    { repo: 'ourEventRings', behind: 31 },
    { repo: 'ourSharedMagnets', behind: null },
  ];
  const r = stalenessReport(rows, 30);
  assert.deepEqual(r.over, ['ourSharedGames', 'ourEventRings']);
  assert.deepEqual(r.unpinned, ['ourSharedMagnets']);
  assert.match(r.lines.join('\n'), /ourSharedGames: 65 commits behind/);
});

test('the app token request is narrowed and can never name the private findings repo', () => {
  assert.deepEqual(tokenRequestBody(['ourAirwaves', 'ourSharedGames']), {
    repositories: ['ourAirwaves', 'ourSharedGames'],
    permissions: { contents: 'write', pull_requests: 'write', metadata: 'read' },
  });
  assert.throws(() => tokenRequestBody([]), /at least one/);
  assert.ok(EXCLUDED_REPOS.includes('ocr-security'));
  assert.throws(() => tokenRequestBody(['ourAirwaves', 'ocr-security']), /never installed/);
  // a dry run asks for read access only
  assert.deepEqual(tokenRequestBody(['ourAirwaves'], { readOnly: true }).permissions, {
    contents: 'read',
    pull_requests: 'read',
    metadata: 'read',
  });
});

test('the app JWT is RS256, short-lived and verifies against the public key', () => {
  const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const pem = privateKey.export({ type: 'pkcs8', format: 'pem' });
  const jwt = signJwt('12345', pem, 1_700_000_000);
  const [h, p, s] = jwt.split('.');
  const dec = (x) => JSON.parse(Buffer.from(x, 'base64url').toString());
  assert.deepEqual(dec(h), { alg: 'RS256', typ: 'JWT' });
  const claims = dec(p);
  assert.equal(claims.iss, '12345');
  assert.ok(claims.exp - claims.iat <= 600, 'ten minutes at most');
  assert.equal(createVerify('RSA-SHA256').update(`${h}.${p}`).verify(publicKey, Buffer.from(s, 'base64url')), true);
});

test('logs carry the repo and the old and new sha, nothing else', () => {
  const line = logLine({ repo: 'ourAirwaves', from: sha(1), to: sha(2), token: 'ghs_secret', jwt: 'a.b.c', key: 'pem' });
  assert.equal(line, `ourAirwaves ${sha(1)} -> ${sha(2)}`);
  assert.doesNotMatch(line, /ghs_|pem|a\.b\.c/);
});

test('the PR is a draft for Matt with the six-line check, and a range that touches CI is called out', () => {
  const body = prBody({ repo: 'ourAirwaves', pin: sha(1), target: sha(25), behind: 65, remaining: 40, files: UI });
  for (const n of [1, 2, 3, 4, 5, 6]) assert.match(body, new RegExp(`^${n}\\. `, 'm'));
  assert.match(body, /Weakened: none/);
  assert.match(body, /40 commits still to go/);
  assert.match(body, /Draft/);
  assert.equal(BOT_BRANCH, 'bot/hub-pin-bump');
  assert.match(prTitle({ target: sha(25), files: ['.github/workflows/ci.yml', ...UI] }), /range touches CI/);
  assert.doesNotMatch(prTitle({ target: sha(25), files: UI }), /CI/);
});

test('the workflow runs only on schedule and dispatch, with read-only default token and no pull_request', () => {
  const text = readFileSync(join(HERE, '..', '..', '..', '.github', 'workflows', 'pin-bump.yml'), 'utf8');
  assert.deepEqual(workflowProblems(text), []);
  assert.ok(workflowProblems(`${text}\n  pull_request:\n`).length > 0);
  assert.ok(workflowProblems(text.replace('contents: read', 'contents: write')).length > 0);
  assert.ok(workflowProblems(text.replace(/permissions:\n {2}contents: read\n/, '')).length > 0);
  assert.ok(workflowProblems(text.replace('schedule:', 'pull_request_target:')).length > 0);
  assert.ok(workflowProblems(text.replace('environment: pin-bot', '')).length > 0);
  assert.ok(workflowProblems(`${text}\n      - uses: some/action@v4\n`).length > 0, 'unpinned action');
});

test('preflight: a spoke whose default branch is not protected is skipped and fails the run', () => {
  assert.equal(preflightProblem({ name: 'main', protected: true }), null);
  assert.match(preflightProblem({ name: 'main', protected: false }), /not protected/);
  assert.match(preflightProblem(null), /not readable/);
  assert.match(preflightProblem({ name: 'main' }), /not protected/);
});

test('CODEOWNERS routes the bot, its workflow and its config to the code owner', () => {
  const owners = readFileSync(join(HERE, '..', '..', '..', '.github', 'CODEOWNERS'), 'utf8');
  assert.match(owners, /^\/scripts\/ci\/pin-bump\/\s+@mzdano/m);
  assert.match(owners, /^\/\.github\/workflows\/pin-bump\.yml\s+@mzdano/m);
});
