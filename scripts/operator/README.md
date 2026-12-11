# Operator tools

Commands for the person at the keyboard, not for CI. Not a package; nothing imports them.

## OcrSecrets: set GitHub secrets for the repo folder you are standing in

Works in Windows PowerShell 5.1 and PowerShell 7. Needs `git` and `gh` (signed in).

**Install (one line, in `$PROFILE`):**

```powershell
. "C:\Users\mzdan\dev\ourCommunityRituals\scripts\operator\OcrSecrets.ps1"
```

Open `$PROFILE` with `notepad $PROFILE` (make it first with `New-Item -Force $PROFILE`). Update by pulling the hub; the line never changes.

### Commands

| Command (alias) | What it does |
|---|---|
| `New-OcrSecret` (`ocr-secret-new`) | Set one value in one or more places |
| `Get-OcrSecret` (`ocr-secret-list`) | List secret **names** and dates (never values), repo and environments |
| `Remove-OcrSecret` (`ocr-secret-rm`) | Delete from one or more places; you type the name to confirm, `-Force` skips |

```powershell
cd C:\Users\mzdan\dev\ourSharedEvents
ocr-secret-new OCR_CI_EDGE_TOKEN -Target repo,stg-edge -ClearClipboardAfter 60   # random value, repo + env
ocr-secret-new CLOUDFLARE_API_TOKEN -Source Clipboard -Target repo               # a token you copied
ocr-secret-list -Target repo,stg-edge
ocr-secret-rm OCR_CI_EDGE_TOKEN -Target stg-edge
```

`-Target` takes `repo` (the default) and/or environment names. `-Repo owner/name` overrides the folder. `-WhatIf` shows what would happen and sets nothing.

### What it promises

- **Target first.** It prints the repo, the name and the places before it sets anything. Outside a git repo it refuses.
- **Never echoes the value.** Not on screen, not in a command line, not in output. The value reaches `gh` only through standard input, with no trailing newline, so what is stored is exactly the value.
- **Random mode** makes 32 random bytes (OS secure random, base64) and copies them to the clipboard so you can paste the same value into the other system. `-ClearClipboardAfter N` clears it after N seconds, only if the clipboard still holds that value.
- **Clipboard mode** reads the clipboard once, trims the line ending, and refuses an empty clipboard. The clipboard is not overwritten.
- A failed place does not stop the others; the command reports it and ends with an error.

### Tests

`Invoke-Pester scripts/operator/OcrSecrets.Tests.ps1` (Pester 5). `git`, `gh`, the clipboard and the clear process are mocked: no real secret is read or set. CI runs it in both PowerShell editions (`.github/workflows/operator-tools.yml`).

### Not covered

Organization secrets, Dependabot and Codespaces secrets, and anything not on GitHub (Cloudflare, Doppler). Those need their own reviewed change.
