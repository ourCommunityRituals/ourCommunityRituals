# Pester 5 tests for ocr-secrets.ps1. Every outside call (gh, git, clipboard, prompt)
# is replaced, so the tests never touch GitHub, a real clipboard, or a real secret.
# Run: Invoke-Pester ./scripts/operator   (in Windows PowerShell 5.1 and in PowerShell 7)

BeforeAll {
    . (Join-Path $PSScriptRoot 'ocr-secrets.ps1')

    function Set-OcrFakeWorld {
        # Default world: inside a git repo whose GitHub repo is acme/widgets.
        $script:GhCalls = New-Object System.Collections.ArrayList
        $script:Clip = $null
        $script:ClearCalls = New-Object System.Collections.ArrayList
        $script:FailOnEnv = $null
        Mock Get-Command { [pscustomobject]@{ Name = 'gh' } } -ParameterFilter { $Name -eq 'gh' }
        Mock Invoke-OcrGit { [pscustomobject]@{ ExitCode = 0; Output = @('true') } }
        Mock Invoke-OcrGh {
            $entry = [pscustomobject]@{ Args = ($Arguments -join ' '); ArgList = $Arguments; Stdin = $StdinValue; HasStdin = (-not [string]::IsNullOrEmpty($StdinValue)) }
            [void]$script:GhCalls.Add($entry)
            if ($Arguments[0] -eq 'repo') { return @('acme/widgets') }
            if ($script:FailOnEnv -and ($Arguments -contains $script:FailOnEnv)) { throw "gh secret set failed (exit 1): boom" }
            if ($Arguments[0] -eq 'secret' -and $Arguments[1] -eq 'list') {
                if ($Arguments -contains '--env') { return @("ENV_ONLY`t2026-12-11T10:00:00Z") }
                return @("OCR_CI_EDGE_TOKEN`t2026-12-10T10:00:00Z", "OTHER`t2026-12-09T10:00:00Z")
            }
            if ($Arguments[0] -eq 'api') { return @('stg-edge') }
            return @()
        }
        Mock Get-OcrClipboard { $script:Clip }
        Mock Set-OcrClipboard { $script:Clip = $Value }
        Mock Start-OcrClipboardClear { [void]$script:ClearCalls.Add([pscustomobject]@{ Hash = $Hash; Seconds = $Seconds }) }
    }
    function Get-SetCalls { @($script:GhCalls | Where-Object { $_.ArgList[0] -eq 'secret' -and $_.ArgList[1] -eq 'set' }) }
    function Get-DeleteCalls { @($script:GhCalls | Where-Object { $_.ArgList[0] -eq 'secret' -and $_.ArgList[1] -eq 'delete' }) }
}

Describe 'New-OcrRandomValue' {
    It 'makes 32 random bytes as base64 (44 characters), different every time' {
        $a = New-OcrRandomValue; $b = New-OcrRandomValue
        $a.Length | Should -Be 44
        $a | Should -Not -Be $b
        ([Convert]::FromBase64String($a)).Length | Should -Be 32
    }
    It 'makes hex of the requested size' {
        (New-OcrRandomValue -Bytes 24 -Format Hex) | Should -Match '^[0-9a-f]{48}$'
    }
    It 'refuses a size under 16 bytes' {
        { New-OcrRandomValue -Bytes 8 } | Should -Throw
    }
}

Describe 'Test-OcrSecretName' {
    It 'accepts normal names' { { Test-OcrSecretName -Name 'OCR_CI_EDGE_TOKEN' } | Should -Not -Throw }
    It 'rejects <n>' -ForEach @(
        @{ n = 'bad-name' }, @{ n = '1START' }, @{ n = 'has space' }, @{ n = 'GITHUB_TOKEN' }, @{ n = 'github_x' }, @{ n = 'a;b' }
    ) { { Test-OcrSecretName -Name $n } | Should -Throw }
}

Describe 'target repo' {
    BeforeEach { Set-OcrFakeWorld }

    It 'refuses clearly outside a git repository, and calls nothing' {
        Mock Invoke-OcrGit { [pscustomobject]@{ ExitCode = 128; Output = @() } }
        { New-OcrSecret OCR_X } | Should -Throw '*not inside a git repository*'
        $script:GhCalls.Count | Should -Be 0
    }
    It 'accepts -Repo outside a git repository' {
        Mock Invoke-OcrGit { [pscustomobject]@{ ExitCode = 128; Output = @() } }
        $r = New-OcrSecret OCR_X -Repo other/thing -NoClipboard 6>$null
        (Get-SetCalls)[0].Args | Should -Be 'secret set OCR_X -R other/thing'
    }
    It 'rejects a malformed -Repo' {
        { New-OcrSecret OCR_X -Repo 'not a repo' } | Should -Throw '*OWNER/NAME*'
    }
    It 'explains when gh is missing' {
        Mock Get-Command { $null } -ParameterFilter { $Name -eq 'gh' }
        { New-OcrSecret OCR_X } | Should -Throw '*GitHub CLI*'
    }
    It 'prints the target repo and environments before setting anything' {
        $out = (New-OcrSecret OCR_X -Environment stg-edge -NoClipboard 6>&1 | Out-String)
        $out | Should -Match 'acme/widgets'
        $out | Should -Match "environment 'stg-edge'"
        $out.IndexOf('acme/widgets') | Should -BeLessThan $out.IndexOf('set   repository')
    }
}

Describe 'New-OcrSecret: setting' {
    BeforeEach { Set-OcrFakeWorld }

    It 'sets the repo and each environment with the same value, passed on stdin only' {
        $null = New-OcrSecret OCR_CI_EDGE_TOKEN -Environment stg-edge 6>$null
        $calls = Get-SetCalls
        $calls.Count | Should -Be 2
        $calls[0].Args | Should -Be 'secret set OCR_CI_EDGE_TOKEN -R acme/widgets'
        $calls[1].Args | Should -Be 'secret set OCR_CI_EDGE_TOKEN -R acme/widgets --env stg-edge'
        $calls[0].HasStdin | Should -BeTrue
        $calls[0].Stdin.Length | Should -Be 44
        $calls[1].Stdin | Should -BeExactly $calls[0].Stdin
        foreach ($c in $calls) { $c.Args | Should -Not -Match ([regex]::Escape($calls[0].Stdin)) }
    }
    It 'never prints or returns the value' {
        $all = (New-OcrSecret OCR_X -Environment a, b *>&1 | Out-String)
        $value = (Get-SetCalls)[0].Stdin
        $value | Should -Not -BeNullOrEmpty
        $all | Should -Not -Match ([regex]::Escape($value))
        $res = New-OcrSecret OCR_X 6>$null
        ($res | Out-String) | Should -Not -Match ([regex]::Escape((Get-SetCalls)[-1].Stdin))
        ($res | ConvertTo-Json -Depth 4) | Should -Not -Match ([regex]::Escape((Get-SetCalls)[-1].Stdin))
    }
    It 'never prints the value with -Verbose either' {
        $all = (New-OcrSecret OCR_X -Verbose *>&1 | Out-String)
        $all | Should -Not -Match ([regex]::Escape((Get-SetCalls)[0].Stdin))
    }
    It 'skips the repo secret with -SkipRepo' {
        $null = New-OcrSecret OCR_X -Environment stg-edge -SkipRepo 6>$null
        (Get-SetCalls).Count | Should -Be 1
        (Get-SetCalls)[0].Args | Should -Match '--env stg-edge$'
    }
    It 'refuses -SkipRepo with no environment' {
        { New-OcrSecret OCR_X -SkipRepo } | Should -Throw '*Nothing to target*'
        (Get-SetCalls).Count | Should -Be 0
    }
    It 'sets an environment only once when it is listed twice' {
        $null = New-OcrSecret OCR_X -Environment stg, stg -SkipRepo 6>$null
        (Get-SetCalls).Count | Should -Be 1
    }
    It 'does nothing with -WhatIf: no value made, no gh set, no clipboard' {
        Mock New-OcrRandomValue { 'SHOULD-NOT-BE-CALLED' }
        $null = New-OcrSecret OCR_X -Environment stg-edge -WhatIf 6>$null
        (Get-SetCalls).Count | Should -Be 0
        Should -Invoke New-OcrRandomValue -Times 0
        $script:Clip | Should -BeNullOrEmpty
    }
    It 'reports a failed target, still sets the others, keeps the value for the clipboard, and raises an error' {
        $script:FailOnEnv = 'bad-env'
        $res = $null
        { $res = New-OcrSecret OCR_X -Environment bad-env, good-env -ErrorAction Stop 6>$null } | Should -Throw '*1 of 3 targets failed*'
        (Get-SetCalls).Count | Should -Be 3
        $script:Clip.Length | Should -Be 44
    }
    It 'does not copy to the clipboard when every target failed' {
        $script:FailOnEnv = 'bad-env'
        { New-OcrSecret OCR_X -Environment bad-env -SkipRepo -ErrorAction Stop 6>$null } | Should -Throw
        $script:Clip | Should -BeNullOrEmpty
        $script:ClearCalls.Count | Should -Be 0
    }
}

Describe 'New-OcrSecret: clipboard' {
    BeforeEach { Set-OcrFakeWorld }

    It 'copies a generated value to the clipboard and schedules the clear with a hash, not the value' {
        $null = New-OcrSecret OCR_X -ClearClipboardAfter 45 6>$null
        $value = (Get-SetCalls)[0].Stdin
        $script:Clip | Should -BeExactly $value
        $script:ClearCalls.Count | Should -Be 1
        $script:ClearCalls[0].Seconds | Should -Be 45
        $script:ClearCalls[0].Hash | Should -Be (Get-OcrHash -Value $value)
        $script:ClearCalls[0].Hash | Should -Not -Be $value
    }
    It 'clears after 120 seconds by default' {
        $null = New-OcrSecret OCR_X 6>$null
        $script:ClearCalls[0].Seconds | Should -Be 120
    }
    It 'does not schedule a clear with -ClearClipboardAfter 0' {
        $null = New-OcrSecret OCR_X -ClearClipboardAfter 0 6>$null
        $script:ClearCalls.Count | Should -Be 0
    }
    It 'leaves the clipboard alone with -NoClipboard' {
        $null = New-OcrSecret OCR_X -NoClipboard 6>$null
        $script:Clip | Should -BeNullOrEmpty
        $script:ClearCalls.Count | Should -Be 0
    }
    It '-FromClipboard sets what was copied (trailing newline dropped), does not rewrite the clipboard, and schedules its clear' {
        $script:Clip = "cf-token-abc123`r`n"
        $null = New-OcrSecret CLOUDFLARE_API_TOKEN_OW -FromClipboard -Environment stg -SkipRepo 6>$null
        (Get-SetCalls)[0].Stdin | Should -BeExactly 'cf-token-abc123'
        Should -Invoke Set-OcrClipboard -Times 0
        $script:ClearCalls.Count | Should -Be 1
        $script:ClearCalls[0].Hash | Should -Be (Get-OcrHash -Value 'cf-token-abc123')
    }
    It '-FromClipboard refuses an empty clipboard and sets nothing' {
        $script:Clip = "  `r`n"
        { New-OcrSecret OCR_X -FromClipboard } | Should -Throw '*clipboard is empty*'
        (Get-SetCalls).Count | Should -Be 0
    }
    It '-FromClipboard does not print the value' {
        $script:Clip = 'super-secret-clip-value'
        $all = (New-OcrSecret OCR_X -FromClipboard *>&1 | Out-String)
        $all | Should -Not -Match 'super-secret-clip-value'
    }
}

Describe 'New-OcrSecret: prompt' {
    BeforeEach { Set-OcrFakeWorld }
    It 'takes the value from the hidden prompt and does not touch the clipboard' {
        Mock Read-OcrSecretPrompt { 'typed-value-123' }
        $all = (New-OcrSecret OCR_X -FromPrompt *>&1 | Out-String)
        (Get-SetCalls)[0].Stdin | Should -BeExactly 'typed-value-123'
        $all | Should -Not -Match 'typed-value-123'
        Should -Invoke Set-OcrClipboard -Times 0
    }
    It 'refuses an empty entry' {
        Mock Read-OcrSecretPrompt { '' }
        { New-OcrSecret OCR_X -FromPrompt } | Should -Throw '*No value*'
    }
}

Describe 'Get-OcrSecretName' {
    BeforeEach { Set-OcrFakeWorld }
    It 'lists repo and environment names with scope, and finds environments itself' {
        $rows = @(Get-OcrSecretName 6>$null)
        $rows.Count | Should -Be 3
        ($rows | Where-Object Scope -eq 'repository').Name | Should -Contain 'OCR_CI_EDGE_TOKEN'
        $env = $rows | Where-Object Scope -eq 'environment'
        $env.Environment | Should -Be 'stg-edge'
        $env.Name | Should -Be 'ENV_ONLY'
    }
    It 'filters by name pattern' {
        $rows = @(Get-OcrSecretName -Name 'OCR_*' 6>$null)
        $rows.Count | Should -Be 1
    }
    It 'only asks gh for names (no value flags, no body)' {
        $null = Get-OcrSecretName 6>$null
        foreach ($c in $script:GhCalls) { $c.HasStdin | Should -BeFalse }
    }
    It 'warns instead of failing when environments cannot be listed' {
        Mock Invoke-OcrGh {
            if ($Arguments[0] -eq 'repo') { return @('acme/widgets') }
            if ($Arguments[0] -eq 'api') { throw 'gh api failed (exit 1): HTTP 403' }
            return @("A`t2026-12-10T10:00:00Z")
        }
        $rows = @(Get-OcrSecretName -WarningAction SilentlyContinue 6>$null)
        $rows.Count | Should -Be 1
    }
}

Describe 'Remove-OcrSecret' {
    BeforeEach { Set-OcrFakeWorld }
    It 'deletes nothing when the typed name is wrong or empty' {
        Mock Read-Host { 'wrong' }
        $null = Remove-OcrSecret OCR_X -Environment stg-edge 6>$null
        (Get-DeleteCalls).Count | Should -Be 0
        Mock Read-Host { '' }
        $null = Remove-OcrSecret OCR_X 6>$null
        (Get-DeleteCalls).Count | Should -Be 0
    }
    It 'requires the exact case' {
        Mock Read-Host { 'ocr_x' }
        $null = Remove-OcrSecret OCR_X 6>$null
        (Get-DeleteCalls).Count | Should -Be 0
    }
    It 'deletes from the repo and each environment after the name is typed' {
        Mock Read-Host { 'OCR_X' }
        $null = Remove-OcrSecret OCR_X -Environment stg-edge 6>$null
        $d = Get-DeleteCalls
        $d.Count | Should -Be 2
        $d[0].Args | Should -Be 'secret delete OCR_X -R acme/widgets'
        $d[1].Args | Should -Be 'secret delete OCR_X -R acme/widgets --env stg-edge'
    }
    It '-Force skips the prompt' {
        Mock Read-Host { throw 'should not prompt' }
        $null = Remove-OcrSecret OCR_X -Force 6>$null
        (Get-DeleteCalls).Count | Should -Be 1
    }
    It '-WhatIf deletes nothing and does not prompt' {
        Mock Read-Host { throw 'should not prompt' }
        $null = Remove-OcrSecret OCR_X -WhatIf 6>$null
        (Get-DeleteCalls).Count | Should -Be 0
    }
}

Describe 'Invoke-OcrGh (against a stand-in gh)' {
    BeforeAll {
        function global:gh {
            $script:StandInIn = @($input)
            $script:StandInArgs = $args
            $global:LASTEXITCODE = $script:StandInExit
            if ($script:StandInExit -ne 0) { 'HTTP 404: Not Found' } else { 'ok' }
        }
    }
    AfterAll { Remove-Item function:global:gh -ErrorAction SilentlyContinue }
    BeforeEach { $script:StandInExit = 0 }

    It 'sends the value on stdin, not in the arguments' {
        $null = Invoke-OcrGh -Arguments @('secret', 'set', 'X', '-R', 'a/b') -StdinValue 'the-value-xyz'
        ($script:StandInIn -join '') | Should -Match 'the-value-xyz'
        ($script:StandInArgs -join ' ') | Should -Not -Match 'the-value-xyz'
    }
    It 'sends no stdin when none is given' {
        $null = Invoke-OcrGh -Arguments @('secret', 'list')
        $script:StandInIn.Count | Should -Be 0
    }
    It 'throws with gh message on a non-zero exit, without the value' {
        $script:StandInExit = 1
        $err = $null
        try { Invoke-OcrGh -Arguments @('secret', 'set', 'X') -StdinValue 'the-value-xyz' } catch { $err = $_.Exception.Message }
        $err | Should -Match 'HTTP 404'
        $err | Should -Not -Match 'the-value-xyz'
    }
}
