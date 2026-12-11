# OcrSecrets.ps1 - operator commands for GitHub secrets, aimed at the repo folder you are standing in.
# Works in Windows PowerShell 5.1 and PowerShell 7. Needs git and the GitHub CLI (gh), signed in.
# Install and rules: scripts/operator/README.md
#
# Rules this file keeps:
#   - A secret value is never printed, logged, put in a command line, or returned as output.
#   - It reaches gh only through gh's standard input, with no trailing newline.
#   - A generated value goes to the clipboard (optionally auto-cleared) and nowhere else.


# The one place that runs a native program. Tests replace this. StdIn is written as UTF-8 without a
# byte-order mark and without a trailing newline; Arguments are validated by the callers (no quotes).
function Invoke-OcrNative {
    [CmdletBinding()]
    param(
        [Parameter(Mandatory)][string]$File,
        [string[]]$Arguments = @(),
        [string]$StdIn
    )
    $psi = New-Object System.Diagnostics.ProcessStartInfo
    $psi.FileName = $File
    $psi.Arguments = ($Arguments | ForEach-Object { if ($_ -match '\s') { '"' + $_ + '"' } else { $_ } }) -join ' '
    $psi.UseShellExecute = $false
    # PowerShell's Set-Location does not move the process folder; use the shell's current folder.
    $psi.WorkingDirectory = (Get-Location -PSProvider FileSystem).ProviderPath
    $psi.CreateNoWindow = $true
    $psi.RedirectStandardOutput = $true
    $psi.RedirectStandardError = $true
    $psi.RedirectStandardInput = $PSBoundParameters.ContainsKey('StdIn')
    $p = New-Object System.Diagnostics.Process
    $p.StartInfo = $psi
    try { [void]$p.Start() } catch { return [pscustomobject]@{ ExitCode = 127; StdOut = ''; StdErr = "cannot run '$File': $($_.Exception.Message)" } }
    if ($psi.RedirectStandardInput) {
        $bytes = (New-Object System.Text.UTF8Encoding($false)).GetBytes($StdIn)
        $p.StandardInput.BaseStream.Write($bytes, 0, $bytes.Length)
        $p.StandardInput.Close()
    }
    $errTask = $p.StandardError.ReadToEndAsync()
    $out = $p.StandardOutput.ReadToEnd()
    $p.WaitForExit()
    [pscustomobject]@{ ExitCode = $p.ExitCode; StdOut = $out; StdErr = $errTask.Result }
}

function Assert-OcrName {
    param([string]$Value, [string]$Pattern, [string]$What)
    if ($Value -notmatch $Pattern) { throw "Not a valid $What : '$Value'" }
}

# owner/name of the repo in the current folder, or a clear refusal.
function Resolve-OcrRepo {
    [CmdletBinding()]
    param([string]$Repo)
    if ($Repo) {
        Assert-OcrName $Repo '^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$' 'repo (expected owner/name)'
        return $Repo
    }
    $inside = Invoke-OcrNative -File 'git' -Arguments @('rev-parse', '--is-inside-work-tree')
    if ($inside.ExitCode -ne 0 -or $inside.StdOut.Trim() -ne 'true') {
        throw 'This folder is not inside a git repo. cd into a repo folder first, or pass -Repo owner/name.'
    }
    $r = Invoke-OcrNative -File 'gh' -Arguments @('repo', 'view', '--json', 'nameWithOwner', '--jq', '.nameWithOwner')
    $name = $r.StdOut.Trim()
    if ($r.ExitCode -ne 0 -or $name -notmatch '^[A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+$') {
        throw "Could not tell which GitHub repo this folder is. Does it have a GitHub remote, and is gh signed in? ($($r.StdErr.Trim()))"
    }
    $name
}

# 'repo' (or empty) means the repo-level secret; anything else is an environment name.
function ConvertTo-OcrScope {
    param([string]$Target)
    if (-not $Target -or $Target -eq 'repo') { return [pscustomobject]@{ Label = 'repo'; Env = $null } }
    Assert-OcrName $Target '^[A-Za-z0-9._-]+$' 'environment name'
    [pscustomobject]@{ Label = "env:$Target"; Env = $Target }
}

function Get-OcrSha256 {
    param([string]$Text)
    $sha = [System.Security.Cryptography.SHA256]::Create()
    try { ([BitConverter]::ToString($sha.ComputeHash([Text.Encoding]::UTF8.GetBytes($Text)))) -replace '-', '' } finally { $sha.Dispose() }
}

# Clears the clipboard after N seconds, but only if it still holds the same value. Runs in a hidden
# STA process (Set-Clipboard needs STA in Windows PowerShell 5.1). Only a hash is handed over.
function Start-OcrClipboardClear {
    [CmdletBinding()]
    param([Parameter(Mandatory)][string]$Value, [Parameter(Mandatory)][int]$Seconds)
    $hash = Get-OcrSha256 $Value
    $hostExe = (Get-Process -Id $PID).Path
    $cmd = "Start-Sleep -Seconds $Seconds; " +
        "`$c = Get-Clipboard -Raw; if (`$c) { `$c = `$c.TrimEnd([char]13,[char]10); " +
        "`$s=[System.Security.Cryptography.SHA256]::Create(); " +
        "`$h=([BitConverter]::ToString(`$s.ComputeHash([Text.Encoding]::UTF8.GetBytes(`$c))))-replace '-',''; " +
        "if (`$h -eq '$hash') { Set-Clipboard -Value `$null } }"
    Start-Process -FilePath $hostExe -WindowStyle Hidden -ArgumentList @('-NoProfile', '-STA', '-Command', $cmd) | Out-Null
}

function New-OcrSecret {
    <#
    .SYNOPSIS
    Set one secret value in one or more places (repo, environments) of the current folder's GitHub repo.
    .DESCRIPTION
    -Source Random (default) makes 32 random bytes (base64) and copies the value to the clipboard.
    -Source Clipboard sets whatever is on the clipboard (for tokens copied from Cloudflare and the like).
    The value is never printed. The target repo and places are printed before anything is set.
    .EXAMPLE
    New-OcrSecret OCR_CI_EDGE_TOKEN -Target repo,stg-edge -ClearClipboardAfter 60
    .EXAMPLE
    New-OcrSecret CLOUDFLARE_API_TOKEN -Source Clipboard -Target repo
    #>
    [CmdletBinding(SupportsShouldProcess = $true, ConfirmImpact = 'Medium')]
    param(
        [Parameter(Mandatory, Position = 0)][string]$Name,
        [ValidateSet('Random', 'Clipboard')][string]$Source = 'Random',
        [string[]]$Target = @('repo'),
        [string]$Repo,
        [ValidateRange(8, 4096)][int]$Bytes = 32,
        [ValidateRange(0, 3600)][int]$ClearClipboardAfter = 0
    )
    Assert-OcrName $Name '^[A-Za-z_][A-Za-z0-9_]*$' 'secret name (letters, digits, underscore)'
    if ($Name -like 'GITHUB_*') { throw 'GitHub does not allow secret names that start with GITHUB_.' }
    $repoName = Resolve-OcrRepo -Repo $Repo
    $scopes = @($Target | Select-Object -Unique | ForEach-Object { ConvertTo-OcrScope $_ })

    $srcText = if ($Source -eq 'Random') { "random, $Bytes bytes, base64" } else { 'clipboard' }
    Write-Host "Repo:    $repoName"
    Write-Host "Name:    $Name"
    Write-Host "Places:  $(($scopes | ForEach-Object Label) -join ', ')"
    Write-Host "Value:   $srcText (hidden)"

    if ($Source -eq 'Random') {
        $buf = New-Object byte[] $Bytes
        $rng = [System.Security.Cryptography.RandomNumberGenerator]::Create()
        try { $rng.GetBytes($buf) } finally { $rng.Dispose() }
        $value = [Convert]::ToBase64String($buf)
        [Array]::Clear($buf, 0, $buf.Length)
    } else {
        $raw = Get-Clipboard -Raw
        $value = if ($raw) { $raw.TrimEnd([char]13, [char]10) } else { '' }
        if (-not $value) { throw 'The clipboard is empty. Copy the token first, then run this again.' }
    }

    $failed = 0; $done = 0
    foreach ($s in $scopes) {
        if (-not $PSCmdlet.ShouldProcess("$repoName ($($s.Label))", "set secret $Name")) { continue }
        $ghArgs = @('secret', 'set', $Name, '-R', $repoName)
        if ($s.Env) { $ghArgs += @('--env', $s.Env) }
        $r = Invoke-OcrNative -File 'gh' -Arguments $ghArgs -StdIn $value
        if ($r.ExitCode -eq 0) { $done++; Write-Host "  set   $Name  [$($s.Label)]" }
        else { $failed++; Write-Warning "  FAILED $Name [$($s.Label)]: $($r.StdErr.Trim())" }
    }

    if ($Source -eq 'Random' -and $done -gt 0) {
        Set-Clipboard -Value $value
        if ($ClearClipboardAfter -gt 0) {
            Start-OcrClipboardClear -Value $value -Seconds $ClearClipboardAfter
            Write-Host "Value copied to the clipboard; it clears itself in $ClearClipboardAfter s."
        } else {
            Write-Host 'Value copied to the clipboard (it does not clear itself; use -ClearClipboardAfter N).'
        }
    } elseif ($Source -eq 'Clipboard' -and $done -gt 0 -and $ClearClipboardAfter -gt 0) {
        Start-OcrClipboardClear -Value $value -Seconds $ClearClipboardAfter
        Write-Host "Clipboard clears itself in $ClearClipboardAfter s."
    }
    $value = $null
    if ($failed -gt 0) { throw "$failed of $($scopes.Count) places failed. See the warnings above." }
}

function Get-OcrSecret {
    <#
    .SYNOPSIS
    List secret NAMES (never values) for the current repo and, with -Target, its environments.
    #>
    [CmdletBinding()]
    param([string[]]$Target = @('repo'), [string]$Repo)
    $repoName = Resolve-OcrRepo -Repo $Repo
    foreach ($t in ($Target | Select-Object -Unique)) {
        $s = ConvertTo-OcrScope $t
        $ghArgs = @('secret', 'list', '-R', $repoName, '--json', 'name,updatedAt', '--jq', '.[] | [.name,.updatedAt] | @tsv')
        if ($s.Env) { $ghArgs += @('--env', $s.Env) }
        $r = Invoke-OcrNative -File 'gh' -Arguments $ghArgs
        if ($r.ExitCode -ne 0) { Write-Warning "[$($s.Label)] $($r.StdErr.Trim())"; continue }
        foreach ($line in ($r.StdOut -split "`r?`n" | Where-Object { $_ })) {
            $f = $line -split "`t"
            [pscustomobject]@{ Repo = $repoName; Place = $s.Label; Name = $f[0]; Updated = $f[1] }
        }
    }
}

function Remove-OcrSecret {
    <#
    .SYNOPSIS
    Delete a secret from one or more places. Asks first; -Force skips the question.
    #>
    [CmdletBinding(SupportsShouldProcess = $true, ConfirmImpact = 'Low')]
    param(
        [Parameter(Mandatory, Position = 0)][string]$Name,
        [string[]]$Target = @('repo'),
        [string]$Repo,
        [switch]$Force
    )
    Assert-OcrName $Name '^[A-Za-z_][A-Za-z0-9_]*$' 'secret name'
    $repoName = Resolve-OcrRepo -Repo $Repo
    $scopes = @($Target | Select-Object -Unique | ForEach-Object { ConvertTo-OcrScope $_ })
    Write-Host "Repo:    $repoName"
    Write-Host "Delete:  $Name from $(($scopes | ForEach-Object Label) -join ', ')"
    if (-not $Force -and -not $WhatIfPreference) {
        $answer = Read-Host "Type the secret name ($Name) to confirm, anything else cancels"
        if ($answer -cne $Name) { Write-Host 'Cancelled. Nothing deleted.'; return }
    }
    $failed = 0
    foreach ($s in $scopes) {
        if (-not $PSCmdlet.ShouldProcess("$repoName ($($s.Label))", "delete secret $Name")) { continue }
        $ghArgs = @('secret', 'delete', $Name, '-R', $repoName)
        if ($s.Env) { $ghArgs += @('--env', $s.Env) }
        $r = Invoke-OcrNative -File 'gh' -Arguments $ghArgs
        if ($r.ExitCode -eq 0) { Write-Host "  deleted $Name [$($s.Label)]" }
        else { $failed++; Write-Warning "  FAILED $Name [$($s.Label)]: $($r.StdErr.Trim())" }
    }
    if ($failed -gt 0) { throw "$failed of $($scopes.Count) places failed." }
}

Set-Alias ocr-secret-new New-OcrSecret
Set-Alias ocr-secret-list Get-OcrSecret
Set-Alias ocr-secret-rm Remove-OcrSecret
