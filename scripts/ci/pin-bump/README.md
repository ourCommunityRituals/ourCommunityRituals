# Weekly hub-pin bump bot (OCR-337)

Opens at most **one small draft PR per spoke** that moves `.ocr-hub-ref` forward, so a spoke can never
fall 65 hub commits behind again. Workflow: `.github/workflows/pin-bump.yml`. Decisions: `lib.mjs`
(tested by `pin-bump.test.mjs`); I/O: `run.mjs`; spoke list: `spokes.json`.

## What it does
- Reads each spoke's pin and compares it with hub `main`. Opens nothing if the pin is current, is not an
  ancestor of hub main, or no path a spoke consumes (`packages/ui/`, `packages/tokens/`, `agent-kit/`) changed.
- Moves a spoke at most 25 commits per PR (`max_step`), so a big gap closes in steps that each meet the
  design check. The one exception: the step stretches just far enough to include the first commit that changes a
  consumed path, so a long quiet stretch cannot strand a spoke; it never stretches past a policy-gate change. It never crosses a change to the policy gate; if the very first commit after the pin changes
  the gate, it opens the PR and says "human vendoring PR needed", because the drift check will be red.
- Staleness report on every run; the run goes red when a spoke is more than 30 commits behind or has no pin.

## What it may not do
- Write anything except the one line of `.ocr-hub-ref`. After the push it re-reads the PR's files; unless the
  diff is exactly one added and one deleted line of that file, it closes the draft, deletes its branch and fails the run.
- Write to a spoke whose default branch is not protected: a preflight skips it and fails the run.
- Touch a `bot/hub-pin-bump` branch unless the app made and GitHub signed its tip commit.
- Plan from a compare the API cut off (250 commits or 300 files): it reports "step by hand" instead.
- Write the vendored policy gate, workflows, CODEOWNERS, the design-check baseline or any governance file.
- Merge, approve, add a label that merges, or enable auto-merge. PRs are drafts; Matt merges.
- Touch `ocr-security`. The app is never installed there (the token request throws if it is named).
- Log a key, JWT or token. Logs are `repo old-sha -> new-sha`.

## Trust model
- Schedule (Mondays 12:17 UTC) and manual dispatch from `main` only. Never `pull_request`. Dispatch defaults to a dry run.
- Default `GITHUB_TOKEN` is `contents: read`. The App key (`PIN_BOT_APP_KEY`) and id (`PIN_BOT_APP_ID`) live only in the
  hub `pin-bot` Environment: required reviewer Matt, deployment branch `main`.
- The job signs a 10-minute JWT with Node's crypto (no third-party action). It mints a read-only installation
  token (contents, pull requests and metadata read) for planning, and a second one-hour token with contents write,
  pull requests write and metadata read only for the push phase, both limited to the named repos. Without the app
  the run fails: there is no personal token fallback.
- Commits are made through the git data API with no author fields, so GitHub signs them as the App.
- Named risk: a compromised hub `main` reaches every spoke. Hub CODEOWNERS and required review stay, and a bump
  range that touches `.github/` says so in the PR title.

## Matt's steps (not done by any agent)
1. Create the GitHub App: permissions Contents write, Pull requests write, Metadata read; no Workflows, Actions,
   Administration, Secrets or Environments permission. Install it only on: OCR-docs, ourAirwaves, ourEventRings,
   ourSharedGames, ourSharedMagnets, ourSharedPulse, ourSharedRecords.
2. In the hub, create the `pin-bot` Environment (required reviewer Matt, branch `main`), variable `PIN_BOT_APP_ID`,
   secret `PIN_BOT_APP_KEY`.
3. In each spoke, protect `main` with a ruleset where the App is not a bypass actor. Reading on 10 Dec 2026
   (`gh api repos/<org>/<repo>/branches/main` and `/rulesets`): hub and OCR-docs protected; the other six spokes
   showed `protected: false` and no rulesets.
4. Run the workflow once as a dry run, read the plan, then let it run.
