#!/usr/bin/env node
// Weekly hub-pin bump bot: reads each spoke's pin, plans a bump (lib.mjs), and unless DRY_RUN is
// "true" opens or refreshes one draft PR per spoke that changes exactly one line of .ocr-hub-ref.
// Logs repo and old/new sha only. Never prints the key, the JWT or a token.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  BOT_BRANCH,
  PIN_FILE,
  buildFiles,
  logLine,
  planBump,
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

async function appToken(spokes) {
  const jwt = signJwt(process.env.PIN_BOT_APP_ID, process.env.PIN_BOT_APP_KEY);
  const inst = await api(jwt, 'GET', `/orgs/${cfg.org}/installation`);
  if (!inst) throw new Error('the bump app is not installed on the organization');
  const t = await api(jwt, 'POST', `/app/installations/${inst.id}/access_tokens`, tokenRequestBody(spokes));
  return t.token;
}

const hubToken = process.env.HUB_TOKEN;
const head = (await api(hubToken, 'GET', `/repos/${cfg.hub}/branches/main`)).commit.sha;
const gateList = await api(hubToken, 'GET', `/repos/${cfg.hub}/commits?sha=main&path=agent-kit/policy-gate&per_page=100`);
const gateCommits = new Set((gateList ?? []).map((c) => c.sha));

const rows = [];
const plans = [];
for (const repo of cfg.spokes) {
  const pinFile = await api(hubToken, 'GET', `/repos/${cfg.org}/${repo}/contents/${PIN_FILE}`);
  const pin = pinFile ? Buffer.from(pinFile.content, 'base64').toString().trim() : null;
  if (!pin || !/^[0-9a-f]{40}$|^[0-9a-f]{7,40}$/.test(pin)) {
    rows.push({ repo, behind: null });
    continue;
  }
  const compare = await api(hubToken, 'GET', `/repos/${cfg.hub}/compare/${pin}...${head}`);
  if (!compare) {
    rows.push({ repo, behind: null });
    continue;
  }
  const c = {
    status: compare.status,
    commits: compare.commits.map((x) => x.sha),
    files: compare.files.map((f) => f.filename),
  };
  const plan = planBump({ spoke: { repo }, compare: c, maxStep: MAX_STEP, gateCommits });
  rows.push({ repo, behind: plan.behind });
  console.log(`${repo}: ${plan.action} (${plan.reason ?? `target ${plan.target.slice(0, 7)}`})`);
  if (plan.action === 'pr') plans.push({ ...plan, pin, files: c.files });
}

const report = stalenessReport(rows, cfg.staleLimit);
console.log(['Staleness report:', ...report.lines].join('\n'));
let failed = report.over.length > 0 || report.unpinned.length > 0;

if (!DRY && plans.length) {
  const token = await appToken(plans.map((p) => p.repo));
  for (const p of plans) {
    const base = `/repos/${cfg.org}/${p.repo}`;
    const repoInfo = await api(token, 'GET', base);
    const main = await api(token, 'GET', `${base}/git/ref/heads/${repoInfo.default_branch}`);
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
    const existing = await api(token, 'GET', `${base}/git/ref/heads/${BOT_BRANCH}`);
    if (existing) {
      const tip = await api(token, 'GET', `${base}/git/commits/${existing.object.sha}`);
      if (!tip.message.startsWith('Bump the hub pin to ')) {
        console.log(`${p.repo}: ${BOT_BRANCH} is not the bot's own; leaving it alone`);
        failed = true;
        continue;
      }
      await api(token, 'PATCH', `${base}/git/refs/heads/${BOT_BRANCH}`, { sha: commit.sha, force: true });
    } else {
      await api(token, 'POST', `${base}/git/refs`, { ref: `refs/heads/${BOT_BRANCH}`, sha: commit.sha });
    }
    const title = prTitle({ target: p.target, files: p.files });
    const body = prBody({ repo: p.repo, pin: p.pin, target: p.target, behind: p.behind, remaining: p.remaining, gateChanged: p.gateChanged, files: p.files });
    const open = await api(token, 'GET', `${base}/pulls?state=open&head=${cfg.org}:${BOT_BRANCH}`);
    let number = open?.[0]?.number;
    if (number) await api(token, 'PATCH', `${base}/pulls/${number}`, { title, body });
    else number = (await api(token, 'POST', `${base}/pulls`, { title, body, head: BOT_BRANCH, base: repoInfo.default_branch, draft: true })).number;
    const files = await api(token, 'GET', `${base}/pulls/${number}/files`);
    if (!verifyOneLine(files)) {
      console.log(`::error::${p.repo} #${number}: the diff is not exactly one changed line of ${PIN_FILE}`);
      failed = true;
    }
    console.log(logLine({ repo: p.repo, from: p.pin, to: p.target }));
  }
} else if (DRY) {
  console.log('Dry run: nothing was changed.');
}
process.exit(failed ? 1 : 0);
