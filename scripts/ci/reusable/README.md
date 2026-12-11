# Reusable workflows (hub)

One copy of the CI that seven spokes used to hand-copy. Ranked item 3 of the 11 Dec 2026 consolidation list.

| Hub workflow | Replaces | Spokes |
|---|---|---|
| `.github/workflows/design-system-check.reusable.yml` | `design-system-check.yml` (3 variants) | OCR-docs, OA, OER, OSG, OSM, OSP, OSR |
| `.github/workflows/docs-ci.reusable.yml` | `docs-ci.yml` (4 variants) | OCR-docs, OA, OSG, OSM, OSP, OSR (OSE and OW later, own PRs) |

Not here, on purpose: `brain-contract-check` and `mutation-testing` differ too much between OSE and OW and need their own design.

## What the variants differed in

Design check: only the pinned SHAs of `actions/checkout` and `actions/setup-node` (OSM was on old v4 pins) and `runs-on` (OSP used `ubuntu-latest`). Docs CI: comments, `runs-on`, OSM's v4 checkout, and OCR-docs' own reusable form. No variant held a fix the others lacked. The shared copy uses the newest pins and `ubuntu-24.04`.

## Caller (thin, in each spoke)

```yaml
jobs:
  design-check:
    name: No spoke-owned tokens or stylesheet (@ocr/ui, pinned)
    permissions:
      contents: read
    uses: ourCommunityRituals/ourCommunityRituals/.github/workflows/design-system-check.reusable.yml@<full 40-char hub SHA>
    secrets:
      OCR_HUB_READ: ${{ secrets.OCR_HUB_READ }}
```

The caller keeps its own `on:` triggers (the docs caller keeps its `paths:` filter) and sets `permissions:` itself, since the caller sets the ceiling. Never pass all secrets at once.

## Two pins, two ways to move

1. `.ocr-hub-ref`: which hub commit the spoke builds and design-checks against. Moves by the weekly pin-bump bot (draft PR, one line).
2. The `@<sha>` on the `uses:` line: which version of these workflows the spoke runs. Moves only by a human PR that Jon reads. The bot never edits it. Dependabot's `github-actions` ecosystem may propose it; no auto-merge may be enabled for it.

The reusable design check fails a run if either pin, or any other hub reference in the spoke's workflows, is not a full SHA of a commit on hub main (matched case-insensitively).

What this does not stop: a PR author who points the caller at a different hub commit, because that commit's workflow simply would not contain the check. The pin step catches mistakes and stale pins. The real gate is human review of every change under `.github/workflows/` in each spoke: each spoke has CODEOWNERS on `/.github/workflows/` (Matt as owner, with "Require review from Code Owners" on), and Jon reads each caller change.

## Required-check names change

A reusable job's check name is `<caller job name> / <called job name>`. Before Matt changes any required-check list, run the caller beside the old job and compare the exact names (listed per repo in the spoke PRs). A wrong name blocks merges quietly.

## Matt's step, only if the proof run fails

Calling a reusable workflow in another repo needs the hub's Actions access to allow it. The hub is public today, so it should work. If the first spoke run says the workflow was not found, the setting is Settings, Actions, General, Access on the hub.

## Counting for the ADR-008 checkpoint

`git ls-files '.github/workflows/*' | wc -l` per repo, before and after.
