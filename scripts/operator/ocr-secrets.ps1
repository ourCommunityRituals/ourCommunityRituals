# ocr-secrets.ps1: operator commands for GitHub Actions secrets.
#
# Dot-source it from $PROFILE (see README.md next to this file):
#     . "$HOME\dev\ourCommunityRituals\scripts\operator\ocr-secrets.ps1"
#
# Commands:
#     New-OcrSecret        set one value in the repo and/or environments, in one go
#     Get-OcrSecretName    list secret NAMES (never values) for the repo and its environments
#     Remove-OcrSecret     delete a secret, after you type its name
#
# Rules this file keeps (owner's secrets rules; Jon reviews every change):
#   - The value is never printed, logged, returned, or put on a command line.
#     It reaches `gh` on standard input only.
#   - Nothing is read back from GitHub. GitHub never returns a secret's value.
#   - The target repo and environments are printed before anything is set.
#   - Works in Windows PowerShell 5.1 and PowerShell 7: no ternary, no ??, no &&.
#
# Do NOT turn on Set-StrictMode here: this file is dot-sourced, so it would change
# the caller's session.

$script:OcrSecretNamePattern = '^[A-Za-z_][A-Za-z0-9_]*$'
$script:OcrRepoPattern = '^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$'
$script:OcrEnvPattern = '^[A-Za-z0-9_. -]{1,100}$'

# ---------------------------------------------------------------------------
# Thin wrappers around the outside world. Tests replace these, so no test ever
# calls the real gh, git or clipboard.
# ---------------------------------------------------------------------------

function Invoke-OcrGh {
    # Runs gh. -StdinValue, when given, is piped to gh's standard input and is
    # never part of the argument list. Returns gh's output lines; throws on a
    # non-zero exit with gh's own message (which never contains the value).
    [CmdletBinding()]
    param(
        [Parameter(Mandatory)][string[]]$Arguments,
        [string]$StdinValue
    )
    $savedEncoding = $OutputEncoding
    try {
        # Pipe UTF-8 without a BOM to gh (Windows PowerShell 5.1 defaults to ASCII).
        $OutputEncoding = New-Object System.Text.UTF8Encoding($false)
        if ($PSBoundParameters.ContainsKey('StdinValue')) {
            $raw = $StdinValue | & gh @Arguments 2>&1
        } else {
            $raw = & gh @Arguments 2>&1
        }
        $code = $LASTEXITCODE
    } finally {
        $OutputEncoding = $savedEncoding
    }
    $lines = @($raw | ForEach-Object { "$_" })
    if ($code -ne 0) {
        throw ("gh {0} failed (exit {1}): {2}" -f $Arguments[0], $code, ($lines -join ' '))
    }
    return $lines
}

function Invoke-OcrGit {
    [CmdletBinding()]
    param([Parameter(Mandatory)][string[]]$Arguments)
    $raw = & git @Arguments 2>$null
    return [pscustomobject]@{ ExitCode = $LASTEXITCODE; Output = @($raw | ForEach-Object { "$_" }) }
}

function Get-OcrClipboard { return (Get-Clipboard -Raw) }

function Set-OcrClipboard {
    [CmdletBinding()]
    param([Parameter(Mandatory)][string]$Value)
    Set-Clipboard -Value $Value
}

function Get-OcrHash {
    # SHA-256 of a string, as lower-case hex. Used only to remember "which clipboard
    # content was ours" without keeping the value around.
    [CmdletBinding()]
    param([Parameter(Mandatory)][string]$Value)
    $sha = [System.Security.Cryptography.SHA256]::Create()
    try {
        $bytes = $sha.ComputeHash([System.Text.Encoding]::UTF8.GetBytes($Value))
    } finally {
        $sha.Dispose()
    }
    return (($bytes | ForEach-Object { $_.ToString('x2') }) -join '')
}

function Start-OcrClipboardClear {
    # Starts a hidden, detached PowerShell that waits $Seconds, then clears the
    # clipboard ONLY if it still holds the value whose hash is given. It survives
    # closing this window. The child gets the hash and the delay, never the value.
    [CmdletBinding()]
    param(
        [Parameter(Mandatory)][string]$Hash,
        [Parameter(Mandatory)][int]$Seconds
    )
    $hostExe = (Get-Process -Id $PID).Path
    $child = @"
Start-Sleep -Seconds $Seconds
Add-Type -AssemblyName System.Windows.Forms
Add-Type -AssemblyName System.Security
`$sha = [System.Security.Cryptography.SHA256]::Create()
`$cur = Get-Clipboard -Raw
if (`$cur) {
  `$h = (`$sha.ComputeHash([System.Text.Encoding]::UTF8.GetBytes(`$cur)) | ForEach-Object { `$_.ToString('x2') }) -join ''
  if (`$h -eq '$Hash') { [System.Windows.Forms.Clipboard]::Clear() }
}
"@
    $encoded = [Convert]::ToBase64String([System.Text.Encoding]::Unicode.GetBytes($child))
    Start-Process -FilePath $hostExe -WindowStyle Hidden -ArgumentList @(
        '-NoProfile', '-NonInteractive', '-Sta', '-EncodedCommand', $encoded
    ) | Out-Null
}

# ---------------------------------------------------------------------------
# Helpers
# ---------------------------------------------------------------------------

function Test-OcrSecretName {
    [CmdletBinding()]
    param([Parameter(Mandatory)][string]$Name)
    if ($Name -notmatch $script:OcrSecretNamePattern) {
        throw "Secret name '$Name' is not allowed: letters, digits and underscores only, and it cannot start with a digit."
    }
    if ($Name -imatch '^GITHUB_') {
        throw "Secret name '$Name' is not allowed: GitHub reserves names that start with GITHUB_."
    }
}

function Resolve-OcrSecretRepo {
    # -Repo wins. Otherwise the repo of the folder you are standing in; refuse if
    # that folder is not inside a git work tree.
    [CmdletBinding()]
    param([string]$Repo)

    if (-not (Get-Command gh -ErrorAction SilentlyContinue)) {
        throw "The GitHub CLI (gh) is not installed or not on PATH. Install it from https://cli.github.com and run 'gh auth login'."
    }
    if ($Repo) {
        if ($Repo -notmatch $script:OcrRepoPattern) {
            throw "-Repo '$Repo' is not in OWNER/NAME form."
        }
        return $Repo
    }
    $inside = Invoke-OcrGit -Arguments @('rev-parse', '--is-inside-work-tree')
    if ($inside.ExitCode -ne 0 -or ($inside.Output -join '').Trim() -ne 'true') {
        throw ("This folder ({0}) is not inside a git repository, so there is no repo to target. cd into a repo folder, or pass -Repo OWNER/NAME." -f (Get-Location).Path)
    }
    $name = (Invoke-OcrGh -Arguments @('repo', 'view', '--json', 'nameWithOwner', '--jq', '.nameWithOwner') | Select-Object -First 1)
    $name = "$name".Trim()
    if ($name -notmatch $script:OcrRepoPattern) {
        throw "Could not work out the GitHub repo for this folder (gh said: '$name'). Is there a GitHub remote? Pass -Repo OWNER/NAME to be explicit."
    }
    return $name
}

function Resolve-OcrSecretTargets {
    # Turns -Environment / -SkipRepo into a plain list of targets.
    [CmdletBinding()]
    param([string[]]$Environment, [switch]$SkipRepo)
    $targets = New-Object System.Collections.ArrayList
    if (-not $SkipRepo) {
        [void]$targets.Add([pscustomobject]@{ Scope = 'repository'; Environment = '' })
    }
    $seen = @{}
    foreach ($e in @($Environment)) {
        if (-not $e) { continue }
        if ($e -notmatch $script:OcrEnvPattern) { throw "Environment name '$e' is not allowed." }
        if ($seen.ContainsKey($e)) { continue }
        $seen[$e] = $true
        [void]$targets.Add([pscustomobject]@{ Scope = 'environment'; Environment = $e })
    }
    if ($targets.Count -eq 0) {
        throw "Nothing to target: -SkipRepo was given with no -Environment."
    }
    return , @($targets)
}

function Format-OcrSecretTargets {
    param($Targets)
    return (($Targets | ForEach-Object {
                if ($_.Scope -eq 'repository') { 'repository' } else { "environment '$($_.Environment)'" }
            }) -join ', ')
}

function New-OcrRandomValue {
    # CSPRNG bytes, as base64 or hex. No Get-Random, no System.Random.
    [CmdletBinding()]
    param(
        [ValidateRange(16, 128)][int]$Bytes = 32,
        [ValidateSet('Base64', 'Hex')][string]$Format = 'Base64'
    )
    $buffer = New-Object byte[] $Bytes
    $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
    try {
        $rng.GetBytes($buffer)
        if ($Format -eq 'Hex') {
            $text = (($buffer | ForEach-Object { $_.ToString('x2') }) -join '')
        } else {
            $text = [Convert]::ToBase64String($buffer)
        }
    } finally {
        $rng.Dispose()
        [Array]::Clear($buffer, 0, $buffer.Length)
    }
    return $text
}

function Read-OcrSecretPrompt {
    # Hidden prompt. The SecureString is turned into text only for the gh pipe.
    [CmdletBinding()]
    param([string]$Label = 'Secret value')
    $secure = Read-Host -AsSecureString -Prompt $Label
    $bstr = [System.Runtime.InteropServices.Marshal]::SecureStringToBSTR($secure)
    try {
        return [System.Runtime.InteropServices.Marshal]::PtrToStringBSTR($bstr)
    } finally {
        [System.Runtime.InteropServices.Marshal]::ZeroFreeBSTR($bstr)
        $secure.Dispose()
    }
}

# ---------------------------------------------------------------------------
# New-OcrSecret
# ---------------------------------------------------------------------------

function New-OcrSecret {
    <#
    .SYNOPSIS
    Sets a GitHub Actions secret in the current folder's repo, and/or in environments, without ever showing the value.

    .DESCRIPTION
    Targets the repo of the folder you are standing in (or -Repo). Prints the target repo and
    environments, then sets the same value in each place.

    Where the value comes from:
      (default)       a new random value from the operating system's CSPRNG
      -FromClipboard  whatever you copied (a token from Cloudflare, say)
      -FromPrompt     a hidden prompt

    A generated value is copied to the clipboard (-NoClipboard to skip). The clipboard is
    cleared after -ClearClipboardAfter seconds (default 120; 0 turns clearing off), but only if
    it still holds that value. For -FromClipboard the same timer clears the token you copied.

    Setting a name that already exists REPLACES it (that is how gh works). Use -WhatIf to see
    the plan without changing anything.

    .EXAMPLE
    New-OcrSecret OCR_CI_EDGE_TOKEN -Environment stg-edge
    Random value into the repo secret and the stg-edge environment secret, copied to the clipboard.

    .EXAMPLE
    New-OcrSecret CLOUDFLARE_API_TOKEN_OW -FromClipboard -Environment stg,prd -SkipRepo
    Takes the token you just copied and sets it in the stg and prd environments only.
    #>
    [CmdletBinding(DefaultParameterSetName = 'Generate', SupportsShouldProcess = $true, ConfirmImpact = 'Medium')]
    param(
        [Parameter(Mandatory, Position = 0)][string]$Name,
        [Parameter(Position = 1)][Alias('Env', 'Environments')][string[]]$Environment,
        [string]$Repo,
        [switch]$SkipRepo,

        [Parameter(ParameterSetName = 'Clipboard', Mandatory)][switch]$FromClipboard,
        [Parameter(ParameterSetName = 'Prompt', Mandatory)][switch]$FromPrompt,

        [Parameter(ParameterSetName = 'Generate')][ValidateRange(16, 128)][int]$Bytes = 32,
        [Parameter(ParameterSetName = 'Generate')][ValidateSet('Base64', 'Hex')][string]$Format = 'Base64',
        [Parameter(ParameterSetName = 'Generate')][switch]$NoClipboard,

        [ValidateRange(0, 86400)][int]$ClearClipboardAfter = 120
    )

    Test-OcrSecretName -Name $Name
    $repoName = Resolve-OcrSecretRepo -Repo $Repo
    $targets = Resolve-OcrSecretTargets -Environment $Environment -SkipRepo:$SkipRepo
    $where = Format-OcrSecretTargets -Targets $targets

    $source = 'a new random value'
    if ($PSCmdlet.ParameterSetName -eq 'Clipboard') { $source = 'the clipboard' }
    if ($PSCmdlet.ParameterSetName -eq 'Prompt') { $source = 'a hidden prompt' }

    Write-Host ("Secret   : {0}" -f $Name)
    Write-Host ("Repo     : {0}" -f $repoName)
    Write-Host ("Targets  : {0}" -f $where)
    Write-Host ("Value    : from {0} (never shown)" -f $source)

    if (-not $PSCmdlet.ShouldProcess("$Name in $repoName ($where)", 'Set secret')) {
        return
    }

    $value = $null
    $results = New-Object System.Collections.ArrayList
    try {
        switch ($PSCmdlet.ParameterSetName) {
            'Clipboard' {
                $value = Get-OcrClipboard
                if ($value) { $value = $value.TrimEnd("`r", "`n") }
                if ([string]::IsNullOrWhiteSpace($value)) {
                    throw "The clipboard is empty (or holds no text). Copy the value first, then run this again."
                }
            }
            'Prompt' {
                $value = Read-OcrSecretPrompt -Label "Value for $Name"
                if ([string]::IsNullOrWhiteSpace($value)) { throw "No value entered." }
            }
            default {
                $value = New-OcrRandomValue -Bytes $Bytes -Format $Format
            }
        }

        foreach ($t in $targets) {
            $ghArgs = @('secret', 'set', $Name, '-R', $repoName)
            if ($t.Scope -eq 'environment') { $ghArgs += @('--env', $t.Environment) }
            $label = $t.Scope
            if ($t.Environment) { $label = "environment '$($t.Environment)'" }
            try {
                [void](Invoke-OcrGh -Arguments $ghArgs -StdinValue $value)
                [void]$results.Add([pscustomobject]@{ Secret = $Name; Repo = $repoName; Target = $label; Status = 'set' })
                Write-Host ("  set   {0}" -f $label) -ForegroundColor Green
            } catch {
                [void]$results.Add([pscustomobject]@{ Secret = $Name; Repo = $repoName; Target = $label; Status = 'FAILED' })
                Write-Host ("  FAILED {0}: {1}" -f $label, $_.Exception.Message) -ForegroundColor Red
            }
        }

        $okCount = @($results | Where-Object { $_.Status -eq 'set' }).Count

        # Clipboard handling: only after at least one target took the value.
        if ($okCount -gt 0) {
            $onClipboard = $false
            if ($PSCmdlet.ParameterSetName -eq 'Generate' -and -not $NoClipboard) {
                Set-OcrClipboard -Value $value
                $onClipboard = $true
                Write-Host 'Copied the new value to the clipboard.'
            }
            if ($PSCmdlet.ParameterSetName -eq 'Clipboard') { $onClipboard = $true }
            if ($onClipboard -and $ClearClipboardAfter -gt 0) {
                Start-OcrClipboardClear -Hash (Get-OcrHash -Value $value) -Seconds $ClearClipboardAfter
                Write-Host ("The clipboard clears in {0} s if it still holds this value." -f $ClearClipboardAfter)
            }
        }
    } finally {
        $value = $null
    }

    $failed = @($results | Where-Object { $_.Status -eq 'FAILED' }).Count
    if ($failed -gt 0) {
        Write-Error ("{0} of {1} targets failed. Nothing was rolled back: the targets marked 'set' have the new value." -f $failed, $results.Count)
    }
    return $results
}

# ---------------------------------------------------------------------------
# Get-OcrSecretName
# ---------------------------------------------------------------------------

function Get-OcrSecretName {
    <#
    .SYNOPSIS
    Lists secret NAMES for the repo and its environments. Values are never available and never shown.

    .EXAMPLE
    Get-OcrSecretName
    Get-OcrSecretName -Environment stg-edge
    Get-OcrSecretName -Name 'OCR_*'
    #>
    [CmdletBinding()]
    param(
        [Alias('Env', 'Environments')][string[]]$Environment,
        [string]$Repo,
        [string]$Name = '*',
        [switch]$SkipRepo
    )
    $repoName = Resolve-OcrSecretRepo -Repo $Repo
    Write-Host ("Repo     : {0}" -f $repoName)

    $parse = {
        param($lines, $scope, $envName)
        foreach ($line in $lines) {
            if ([string]::IsNullOrWhiteSpace($line)) { continue }
            $parts = $line -split "`t"
            if ($parts[0] -like $Name) {
                $updated = ''
                if ($parts.Count -gt 1) { $updated = $parts[1] }
                [pscustomobject]@{ Scope = $scope; Environment = $envName; Name = $parts[0]; Updated = $updated }
            }
        }
    }

    if (-not $SkipRepo) {
        $lines = Invoke-OcrGh -Arguments @('secret', 'list', '-R', $repoName)
        & $parse $lines 'repository' ''
    }

    $envs = @($Environment | Where-Object { $_ })
    if ($envs.Count -eq 0) {
        try {
            $envs = @(Invoke-OcrGh -Arguments @('api', "repos/$repoName/environments", '--jq', '.environments[].name') |
                    Where-Object { $_ })
        } catch {
            Write-Warning "Could not list environments for $repoName ($($_.Exception.Message)). Pass -Environment to name them."
            $envs = @()
        }
    }
    foreach ($e in $envs) {
        if ($e -notmatch $script:OcrEnvPattern) { Write-Warning "Skipping environment with an unexpected name: '$e'"; continue }
        $lines = Invoke-OcrGh -Arguments @('secret', 'list', '-R', $repoName, '--env', $e)
        & $parse $lines 'environment' $e
    }
}

# ---------------------------------------------------------------------------
# Remove-OcrSecret
# ---------------------------------------------------------------------------

function Remove-OcrSecret {
    <#
    .SYNOPSIS
    Deletes a secret from the repo and/or environments, after you type its name to confirm.

    .DESCRIPTION
    Deleting is permanent: GitHub cannot restore a secret, you would have to set it again.
    -Force skips the typed confirmation (for scripts). -WhatIf shows the plan only.

    .EXAMPLE
    Remove-OcrSecret OCR_CI_EDGE_TOKEN -Environment stg-edge
    #>
    [CmdletBinding(SupportsShouldProcess = $true, ConfirmImpact = 'Medium')]
    param(
        [Parameter(Mandatory, Position = 0)][string]$Name,
        [Parameter(Position = 1)][Alias('Env', 'Environments')][string[]]$Environment,
        [string]$Repo,
        [switch]$SkipRepo,
        [switch]$Force
    )
    Test-OcrSecretName -Name $Name
    $repoName = Resolve-OcrSecretRepo -Repo $Repo
    $targets = Resolve-OcrSecretTargets -Environment $Environment -SkipRepo:$SkipRepo
    $where = Format-OcrSecretTargets -Targets $targets

    Write-Host ("DELETE secret {0}" -f $Name) -ForegroundColor Yellow
    Write-Host ("Repo     : {0}" -f $repoName)
    Write-Host ("Targets  : {0}" -f $where)

    if (-not $PSCmdlet.ShouldProcess("$Name in $repoName ($where)", 'Delete secret')) { return }

    if (-not $Force) {
        $typed = Read-Host -Prompt "Type the secret name ($Name) to delete it, or press Enter to cancel"
        if ($typed -cne $Name) {
            Write-Host 'Cancelled. Nothing was deleted.'
            return
        }
    }

    $results = New-Object System.Collections.ArrayList
    foreach ($t in $targets) {
        $ghArgs = @('secret', 'delete', $Name, '-R', $repoName)
        if ($t.Scope -eq 'environment') { $ghArgs += @('--env', $t.Environment) }
        $label = $t.Scope
        if ($t.Environment) { $label = "environment '$($t.Environment)'" }
        try {
            [void](Invoke-OcrGh -Arguments $ghArgs)
            [void]$results.Add([pscustomobject]@{ Secret = $Name; Repo = $repoName; Target = $label; Status = 'deleted' })
            Write-Host ("  deleted {0}" -f $label) -ForegroundColor Green
        } catch {
            [void]$results.Add([pscustomobject]@{ Secret = $Name; Repo = $repoName; Target = $label; Status = 'FAILED' })
            Write-Host ("  FAILED {0}: {1}" -f $label, $_.Exception.Message) -ForegroundColor Red
        }
    }
    $failed = @($results | Where-Object { $_.Status -eq 'FAILED' }).Count
    if ($failed -gt 0) { Write-Error ("{0} of {1} targets failed." -f $failed, $results.Count) }
    return $results
}
