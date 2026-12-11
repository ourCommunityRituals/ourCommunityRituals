# Operator commands: GitHub secrets

PowerShell commands for setting GitHub Actions secrets from whatever repo folder you are standing in. Works in Windows PowerShell 5.1 and PowerShell 7. The value is never printed, logged or put on a command line; it goes to `gh` on standard input only.

## Install (one line, once per PowerShell)

Open the PowerShell you use, paste this, then open a new window:

```powershell
if (!(Test-Path $PROFILE)) { New-Item -ItemType File -Force $PROFILE | Out-Null }; Add-Content $PROFILE '. "$HOME\dev\ourCommunityRituals\scripts\operator\ocr-secrets.ps1"'
```

Windows PowerShell 5.1 and PowerShell 7 have separate profiles, so run it once in each one you use. Needs `gh` signed in (`gh auth login`) and a git clone of the hub at `~\dev\ourCommunityRituals` (pull it to get updates).

## Use

```powershell
cd ~\dev\ourSharedEvents

# New random value into the repo secret and the stg-edge environment secret.
# Copied to the clipboard, which clears itself after 120 s.
New-OcrSecret OCR_CI_EDGE_TOKEN -Environment stg-edge

# A token you copied from Cloudflare, into two environments only
New-OcrSecret CLOUDFLARE_API_TOKEN_OW -FromClipboard -Environment stg,prd -SkipRepo

# See where it would go without changing anything
New-OcrSecret OCR_CI_EDGE_TOKEN -Environment stg-edge -WhatIf

Get-OcrSecretName                 # names + last-updated, repo and every environment (never values)
Get-OcrSecretName -Name 'OCR_*'

Remove-OcrSecret OCR_CI_EDGE_TOKEN -Environment stg-edge   # you must type the name to confirm
```

| Command | What it does |
|---|---|
| `New-OcrSecret NAME` | Sets one value in the repo and each `-Environment`. `-SkipRepo` leaves the repo secret alone. `-Repo OWNER/NAME` overrides the folder. |
| value source | default: new CSPRNG value (`-Bytes 32`, `-Format Base64\|Hex`). `-FromClipboard`: what you copied. `-FromPrompt`: hidden prompt. |
| clipboard | A generated value is copied (`-NoClipboard` to skip). `-ClearClipboardAfter 120` (seconds; `0` = never) clears it only if it still holds that value. Also applies to `-FromClipboard`. |
| `Get-OcrSecretName` | Lists names, scope and last-updated. GitHub never returns a value, so there is nothing to show. |
| `Remove-OcrSecret NAME` | Deletes from the repo and/or environments after you type the exact name. `-Force` skips that, `-WhatIf` previews. |

Before anything is set, it prints the repo and targets. Outside a git folder it stops with a clear message (or pass `-Repo`). Setting a name that exists **replaces** it.

## Limits to know about

- A secret value can still land on the clipboard history. Windows clipboard history (Win+V) and cloud clipboard keep copies after the timed clear; turn them off in Settings, System, Clipboard, or use `-NoClipboard` / `-FromPrompt`.
- Strings in PowerShell memory cannot be wiped reliably; the value is dropped as soon as the last target is set.
- Repo and environment names are checked against GitHub's allowed characters before any call.

## Tests

`Invoke-Pester scripts/operator` (Pester 5). Every outside call (`gh`, `git`, clipboard, prompt) is replaced, so no test touches GitHub or a real secret. CI (`.github/workflows/operator-tools.yml`) runs them on a Windows runner in both 5.1 and 7.
