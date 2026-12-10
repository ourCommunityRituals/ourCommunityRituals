# agent-kit: one copy of the agent guard rails

The shared agent kit lives here once. Every OCR repo that wants it carries a **vendored copy**
and proves in CI that the copy is byte-identical to this one.

## What is in it

| Folder | What | Where it came from |
| --- | --- | --- |
| `policy-gate/` | The Claude Code PreToolUse hook that blocks workstation deploys, production changes, secret writes, force pushes, admin merges and credential reads; its 542-case suite; its case lock; and the lock script | ourSharedEvents `.claude/hooks/` at OSE commit `3a846a7` (the three gate files are byte-for-byte copies; `lock-cases.mjs` is OSE's `scripts/hardening/lock-hook-cases.mjs` with only the file locations changed) |
| `check-drift.mjs` | Fails when a repo's vendored copy differs from this one. Kit folders are flat; a nested folder is refused (it would need a recursive compare) | new |

Not here yet: the sync skill (follow-up PR, written against the eight rungs of `OCR_STANDARD_reconciliationLoop` section 0; method: count the numbered list there), and a place for a repo's own extra rules. The gate has no overlay hook point on purpose: a repo-specific rule needs its own reviewed change to the gate, so nobody keeps a local fork.

## Rules

- **Sharing may not weaken the gate.** A change to the gate, its suite or its lock needs Jon's sign-off
  and Matt's review (`/agent-kit/` is in CODEOWNERS). Lock counts only go down on purpose.
- **A hub change reaches a repo only when that repo's PR bumps its hub pin** (`.ocr-hub-ref`).
- **The owner installs the hook.** Agents cannot edit their own settings. See the install and verify
  steps in the gate's origin README (ourSharedEvents `.claude/hooks/README.md`); they are unchanged.
- **The gate matches command text and fails open on unparseable input.** It is a seat belt, not a wall.

## How a repo adopts it

1. Copy `agent-kit/policy-gate/` into the repo (for example `.claude/hooks/`), in a PR.
2. Add a CI step that runs, with the hub staged at the commit in `.ocr-hub-ref`:
   `node <hub>/agent-kit/check-drift.mjs --vendored .claude/hooks`
3. Run the suite from the repo root: `node --test .claude/hooks/policy-gate.test.mjs`
   (a few cases depend on the working directory).

## Checks in this repo

`.github/workflows/agent-kit.yml` runs on every PR: the 542 gate cases, the case lock, the drift
check's born-red tests, and the drift check against this folder itself.

## Facts and their method

- **542 cases**: `tests` field of `policy-gate.cases.lock.json`, and the count printed by
  `node --test agent-kit/policy-gate/policy-gate.test.mjs`. The OSE README still says 504 (the count when
  the rules of 2026-10-12 were added); the lock and the run are the current number.
- **Born red**: renaming the `git-force-push` rule in a copy of the gate turned 20 cases red.
