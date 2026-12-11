// Guards for the hub's reusable workflows (Jon's must-haves, 11 Dec 2026). Pure functions, no network.

// Problems that would make a reusable workflow unsafe to call from a spoke. Empty list = fine.
export function reusableProblems(text, { secretsAllowed = [] } = {}) {
  const problems = [];
  const on = text.match(/^on:\n((?: {2}.*\n|\n)+)/m);
  const triggers = on ? [...on[1].matchAll(/^ {2}([a-z_]+):/gm)].map((m) => m[1]) : [];
  if (triggers.length !== 1 || triggers[0] !== 'workflow_call') {
    problems.push(`on: must be workflow_call only (found: ${triggers.join(', ') || 'none'})`);
  }
  if (/pull_request_target|^\s*schedule\s*:/m.test(text)) problems.push('has a forbidden trigger');
  if (/^\s*secrets:\s*inherit/m.test(text)) problems.push('uses secrets: inherit');
  const top = text.match(/^permissions:\n((?: {2}.+\n)+)/m);
  if (!top) problems.push('no top-level permissions block');
  else if (top[1].trim() !== 'contents: read') problems.push('top-level permissions must be contents: read only');
  if (/:\s*write\b/.test(text)) problems.push('a write permission appears');
  for (const m of text.matchAll(/^\s*-?\s*uses:\s*(\S+)/gm)) {
    if (!/@[0-9a-f]{40}$/.test(m[1])) problems.push(`action not pinned by full sha: ${m[1]}`);
  }
  const declared = [...text.matchAll(/^ {6}([A-Z][A-Z0-9_]+):\n {8}description:/gm)].map((m) => m[1]);
  for (const s of declared) if (!secretsAllowed.includes(s)) problems.push(`undeclared secret allowed: ${s}`);
  // A secret may appear only as step-scoped env (`NAME: ${{ secrets.NAME }}`) or a checkout `token:` input,
  // never at workflow or job level and never inside a run script.
  for (const m of text.matchAll(/^(\s*)(\S[^\n]*secrets\.[A-Z_]+[^\n]*)$/gm)) {
    const line = m[2];
    const stepLevel = m[1].length >= 10; // step env and step `with:` sit at 10+ spaces; job/workflow level does not
    if (!stepLevel || !/^(?:[A-Z_]+|token): \$\{\{ secrets\.[A-Z_]+ \}\}$/.test(line)) problems.push(`secret used outside step env/token: ${line}`);
  }
  for (const r of text.matchAll(/run: \|\n((?: {10,}.*\n|\n)+)/g)) {
    if (/secrets\./.test(r[1])) problems.push('a run script reads secrets.* directly');
    if (/echo[^\n]*\$\{?OCR_HUB_READ/.test(r[1])) problems.push('a run script echoes the hub token');
  }
  return problems;
}

// The shell text of the step named `name`, so a test can run what the workflow runs.
export function stepScript(text, name) {
  const i = text.indexOf(`- name: ${name}`);
  if (i < 0) throw new Error(`no step named ${name}`);
  const rest = text.slice(i);
  const m = rest.match(/ run: \|\n((?: {10}.*\n|\n)+)/);
  if (!m) throw new Error(`step ${name} has no run block`);
  return m[1].replace(/^ {10}/gm, '');
}
