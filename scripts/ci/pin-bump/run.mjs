#!/usr/bin/env node
// Weekly hub-pin bump bot: reads each spoke's pin (with a read-only app token), plans a bump (lib.mjs),
// and unless DRY_RUN is "true" opens or refreshes one draft PR per spoke that changes exactly one line of
// .ocr-hub-ref (with a second, write-scoped token minted only for that phase).
// Logs repo and old/new sha only. Never prints the key, the JWT or a token.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  BOT_BRANCH,
  PIN_FILE,
  buildFiles,
  isBotOwned,
  logLine,
  planBump,
  preflightProblem,
  prBody,
  prTitle,
  signJwt,
  stalenessReport,
  tokenRequestBody,
  verifyOneLine,
} from './lib.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const cfg = JSON.parse(readFileSync(join(HERE, 'spokes.json'), 'utf8'));
const DRY = process.env.DRY_RUN !== 'false';
const MAX_STEP = Math.max(1, Number.parseInt(process.env.MAX_STEP ?? '25', 10) || 25);
const COMPARE_CAP = 250; // GitHub's compare API returns at most 250 commits and 300 files

async function api(token, method, path, body) {
  const res = await fetch(`https://api.github.com${path}`, {
    method,
    headers: {
      authorization: `Bearer ${token}`,
      accept: 'application/vnd.github+json',
      'x-github-api-version': '2022-11-28',
      'content-type': 'application/json',
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`${method} ${path.split('?')[0]} -> HTTP ${res.status}`);
  return res.status === 204 ? {} : res.json();
}

if (!process.env.PIN_BOT_APP_ID || !process.env.PIN_BOT_APP_KEY) {
  console.error('::error::the bump app is not configured (PIN_BOT_APP_ID / PIN_BOT_APP_KEY in the pin-bot environment)');
  process.exit(1);
}
const jwt = () => signJwt(process.env.PIN_BOT_APP_ID, process.env.PIN_BOT_APP_KEY);
const installation = await api(jwt(), 'GET', `/orgs/${cfg.org}/installation`);
if (!installation) {
  console.error('::error::the bump app is not installed on the organization');
  process.exit(1);
}
async function appToken(readOnly) {
  const t = await api(
    jwt(),
    'POST',
    `/app/installations/${installation.id}/access_tokens`,
    tokenRequestBody(cfg.spokes, { readOnly }),
  );
  return t.token;
}

// Planning phase: read access only, so a dry run proves the same reads the real run needs.
const readToken = await appToken(true);
const hubToken = process.env.HUB_TOKEN;
const head = (await api(hubToken, 'GET', `/repos/${cfg.hub}/branches/main`)).commit.sha;
const gateList = await api(hubToken, 'GET', `/repos/${cfg.hub}/commits?sha=main&path=agent-kit/policy-gate&per_page=100`);
const gateCommits = new Set((gateList ?? []).map((c) => c.sha));
const fileCache = new Map();
async function filesOf(sha) {
  if (!fileCache.has(sha)) {
    const c = await api(hubToken, 'GET', `/repos/${cfg.hub}/commits/${sha}`);
    fileCache.set(sha, (c?.files ?? []).map((f) => f.filename));
  }
  return fileCache.get(sha);
}

const rows = [];
const plans = [];
let failed = false;
for (const repo of cfg.spokes) {
  const base = `/repos/${cfg.org}/${repo}`;
  const info = await api(readToken, 'GET', base);
  const branch = info ? await api(readToken, 'GET', `${base}/branches/${info.default_branch}`) : null;
  const problem = preflightProblem(branch);
  if (problem) {
    console.log(`::error::${repo}: ${problem}; skipped`);
    failed = true;
  }
  const pinFile = await api(readToken, 'GET', `${base}/contents/${PIN_FILE}`);
  const pin = pinFile ? Buffer.from(pinFile.content, 'base64').toString().trim() : null;
  if (!pin || !/^[0-9a-f]{7,40}$/.test(pin)) {
    rows.push({ repo, behind: null });
    continue;
  }
  const compare = await api(hubToken, 'GET', `/repos/${cfg.hub}/compare/${pin}...${head}`);
  if (!compare) {
    rows.push({ repo, behind: null });
    continue;
  }
  const commits = compare.commits.map((x) => x.sha);
  const truncated = commits.length >= COMPARE_CAP || compare.total_commits > commits.length || compare.files.length >= 300;
  const commitFiles = {};
  if (compare.status === 'ahead' && !truncated) for (const c of commits) commitFiles[c] = await filesOf(c);
  const plan = planBump({
    spoke: { repo },
    compare: { status: compare.status, commits, commitFiles, truncated, total: compare.total_commits },
    maxStep: MAX_STEP,
    gateCommits,
  });
  rows.push({ repo, behind: plan.behind });
  console.log(`${repo}: ${plan.action} (${plan.reason ?? `target ${plan.target.slice(0, 7)}`})`);
  if (plan.action === 'skip') failed = true;
  if (plan.action === 'pr' && !problem) plans.push({ ...plan, pin });
}

const report = stalenessReport(rows, cfg.staleLimit);
console.log(['Staleness report:', ...report.lines].join('\n'));
if (report.over.length || report.unpinned.length) failed = true;

if (DRY) {
  console.log('Dry run: nothing was changed.');
} else if (plans.length) {
  // Push phase: the only place a write-scoped token exists.
  const token = await appToken(false);
  const slug = (await api(jwt(), 'GET', '/app')).slug;
  const botUser = await api(token, 'GET', `/users/${slug}%5Bbot%5D`);
  for (const p of plans) {
    const base = `/repos/${cfg.org}/${p.repo}`;
    const repoInfo = await api(token, 'GET', base);
    const main = await api(token, 'GET', `${base}/git/ref/heads/${repoInfo.default_branch}`);
    const existing = await api(token, 'GET', `${base}/git/ref/heads/${BOT_BRANCH}`);
    if (existing) {
      const tip = await api(token, 'GET', `${base}/git/commits/${existing.object.sha}`);
      if (!botUser || !isBotOwned(tip, slug, botUser.id)) {
        console.log(`::error::${p.repo}: ${BOT_BRANCH} was not made and signed by the app; left alone`);
        failed = true;
        continue;
      }
    }
    const mainCommit = await api(token, 'GET', `${base}/git/commits/${main.object.sha}`);
    const [file] = buildFiles({ target: p.target });
    const tree = await api(token, 'POST', `${base}/git/trees`, {
      base_tree: mainCommit.tree.sha,
      tree: [{ path: file.path, mode: '100644', type: 'blob', content: file.content }],
    });
    // Created through the API with no author fields, so GitHub signs it as the app.
    const commit = await api(token, 'POST', `${base}/git/commits`, {
      message: `Bump the hub pin to ${p.target.slice(0, 7)}`,
      tree: tree.sha,
      parents: [main.object.sha],
    });
    if (existing) await api(token, 'PATCH', `${base}/git/refs/heads/${BOT_BRANCH}`, { sha: commit.sha, force: true });
    else await api(token, 'POST', `${base}/git/refs`, { ref: `refs/heads/${BOT_BRANCH}`, sha: commit.sha });
    const title = prTitle({ target: p.target, files: p.files });
    const body = prBody({ repo: p.repo, pin: p.pin, target: p.target, behind: p.behind, remaining: p.remaining, gateChanged: p.gateChanged, files: p.files });
    const open = await api(token, 'GET', `${base}/pulls?state=open&head=${cfg.org}:${BOT_BRANCH}`);
    let number = open?.[0]?.number;
    if (number) await api(token, 'PATCH', `${base}/pulls/${number}`, { title, body });
    else number = (await api(token, 'POST', `${base}/pulls`, { title, body, head: BOT_BRANCH, base: repoInfo.default_branch, draft: true })).number;
    const files = await api(token, 'GET', `${base}/pulls/${number}/files`);
    if (!verifyOneLine(files)) {
      // The diff is not what the bot meant: close the draft and delete its branch, then fail.
      await api(token, 'PATCH', `${base}/pulls/${number}`, { state: 'closed' });
      await api(token, 'DELETE', `${base}/git/refs/heads/${BOT_BRANCH}`);
      console.log(`::error::${p.repo} #${number}: the diff was not exactly one changed line of ${PIN_FILE}; closed and branch deleted`);
      failed = true;
      continue;
    }
    console.log(logLine({ repo: p.repo, from: p.pin, to: p.target }));
  }
}
process.exit(failed ? 1 : 0);
