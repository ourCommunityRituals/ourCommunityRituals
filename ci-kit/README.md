# ci-kit: shared CI scripts, one copy

Small CI scripts that several repos copy by hand live here once. A repo that wants one carries a
**vendored copy** and proves in CI that it is byte-identical to this one, with the same
`agent-kit/check-drift.mjs` the policy gate uses:

```
node <hub>/agent-kit/check-drift.mjs --kit ci-kit/<name> --vendored <dir holding the copy>
```

## What is in v1

| Folder | File | What it does |
| --- | --- | --- |
| `pragma-audit/` | `pragma_audit.py` | Audits coverage-pragma use in the flags tests. Byte-identical in OSE, OW, hub and OCR-docs (sha256 `7a58ff5c`). Nothing drift-checked it before. |
| `brain-pin/` | `brain-pin.sh` | Moves an OCR-docs checkout to the commit in `.ocr-brain-ref` and refuses a pin that is not on OCR-docs main. A security control. |

`security_gate.py` is not here: it already has its own drift check (`Shared security_gate.py drift check` in `ci.yml`).

## Which copy is the authority

The **ourSharedEvents originals** (OSE commit `a2e0508`, paths in `source.lock.json`). The hub copy must stay byte-identical to them. `source.lock.json` pins each file's sha256, and a test fails if any ci-kit file or the lock changes alone. Changing a hash needs Jon and Matt and a re-check against OSE main.

Honest limit: the hub's CI cannot read OSE (no token for it), so the check against OSE main is done by hand when a hash changes, and recorded in the PR. A token with read access to OSE would let CI do it; that is Matt's call and not assumed.

### brain-pin.sh: OSE and OW differ

The OSE copy (and the hub's, which matches it) is the authority because its wording is generic ("this repo"). ourWKRP's copy was the pilot and differs by 6 lines: 2 comment words and one error message that names WKRP. That is a difference, not a free pass: the drift check does not ignore it. ourWKRP adopts by reconciling its wording to this copy in its own PR (its epic OW-237). Because this script refuses a pin that is not on main, any weakening of it is a security change Jon reads.

## Not in v1

`mutation-file-floor.mjs`, `render-pipeline-board.mjs`, `review-canary-check.mjs` and `install-playwright-browsers.sh` differ by 50 to 300 lines between OSE and OW. They need reconciliation first (Linear OCR-341).

## Rules

- Kit folders are flat. The drift check refuses nested folders, symlinks (in the kit or the vendored copy), an empty kit and a missing vendored folder; it never passes on any of those.
- `--kit` takes `policy-gate` or `ci-kit/<name>` only (lower-case letters and dashes, no dots, no extra slashes).
- A hub change reaches a repo only when that repo's PR bumps its hub pin (`.ocr-hub-ref`).
- `/ci-kit/` is in CODEOWNERS (Matt).
