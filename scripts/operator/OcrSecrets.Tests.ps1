# Pester 5 tests. The native programs (git, gh), the clipboard and the clipboard-clear process are
# all mocked: no real secret is set, read or printed. Run: Invoke-Pester scripts/operator/OcrSecrets.Tests.ps1
BeforeAll {
    . "$PSScriptRoot/OcrSecrets.ps1"
    $script:calls = New-Object System.Collections.ArrayList
    function script:Ok($out = '') { [pscustomobject]@{ ExitCode = 0; StdOut = $out; StdErr = '' } }
}

Describe 'Resolve-OcrRepo' {
    It 'refuses outside a git repo' {
        Mock Invoke-OcrNative { [pscustomobject]@{ ExitCode = 128; StdOut = ''; StdErr = 'not a git repository' } }
        { Resolve-OcrRepo } | Should -Throw '*not inside a git repo*'
    }
    It 'returns owner/name from gh' {
        Mock Invoke-OcrNative { if ($File -eq 'git') { Ok "true`n" } else { Ok "acme/widgets`n" } }
        Resolve-OcrRepo | Should -Be 'acme/widgets'
    }
    It 'refuses a repo with no GitHub remote' {
        Mock Invoke-OcrNative { if ($File -eq 'git') { Ok "true`n" } else { [pscustomobject]@{ ExitCode = 1; StdOut = ''; StdErr = 'no remote' } } }
        { Resolve-OcrRepo } | Should -Throw '*Could not tell*'
    }
    It 'refuses a malformed -Repo' {
        { Resolve-OcrRepo -Repo 'a b;c' } | Should -Throw
    }
}

Describe 'New-OcrSecret' {
    BeforeEach {
        $script:calls.Clear()
        Mock Resolve-OcrRepo { 'acme/widgets' }
        Mock Invoke-OcrNative { [void]$script:calls.Add(@{ Args = $Arguments; StdIn = $StdIn }); Ok }
        Mock Set-Clipboard { $script:clip = $Value }
        Mock Get-Clipboard { $script:clip }
        Mock Start-OcrClipboardClear {}
        Mock Write-Host {}
    }
    It 'rejects bad names and GITHUB_ names' {
        { New-OcrSecret 'bad-name' } | Should -Throw
        { New-OcrSecret 'GITHUB_X' } | Should -Throw
        $script:calls.Count | Should -Be 0
    }
    It 'sets repo and env, value only on stdin, no newline, never in arguments' {
        New-OcrSecret OCR_TEST -Target repo, stg-edge
        $script:calls.Count | Should -Be 2
        $script:calls[0].Args | Should -Be @('secret', 'set', 'OCR_TEST', '-R', 'acme/widgets')
        $script:calls[1].Args | Should -Be @('secret', 'set', 'OCR_TEST', '-R', 'acme/widgets', '--env', 'stg-edge')
        $script:calls[0].StdIn | Should -Be $script:calls[1].StdIn
        $script:calls[0].StdIn | Should -Match '^[A-Za-z0-9+/]{43}=$'
        ($script:calls | ForEach-Object { $_.Args }) -join ' ' | Should -Not -Match $script:calls[0].StdIn.Substring(0, 12)
    }
    It 'copies the generated value to the clipboard and never writes it to the host' {
        New-OcrSecret OCR_TEST
        $script:clip | Should -Be $script:calls[0].StdIn
        Should -Invoke Write-Host -ParameterFilter { "$Object" -like "*$($script:clip)*" } -Times 0
    }
    It 'two runs make different values' {
        New-OcrSecret OCR_TEST; $a = $script:calls[0].StdIn
        $script:calls.Clear(); New-OcrSecret OCR_TEST; $b = $script:calls[0].StdIn
        $a | Should -Not -Be $b
    }
    It 'starts the clipboard clear only when asked' {
        New-OcrSecret OCR_TEST
        Should -Invoke Start-OcrClipboardClear -Times 0
        New-OcrSecret OCR_TEST -ClearClipboardAfter 30
        Should -Invoke Start-OcrClipboardClear -Times 1 -ParameterFilter { $Seconds -eq 30 }
    }
    It 'clipboard mode sets the clipboard text, trimmed, and does not overwrite the clipboard' {
        $script:clip = "tok_123`r`n"
        New-OcrSecret OCR_TEST -Source Clipboard
        $script:calls[0].StdIn | Should -Be 'tok_123'
        Should -Invoke Set-Clipboard -Times 0
    }
    It 'clipboard mode refuses an empty clipboard' {
        $script:clip = ''
        { New-OcrSecret OCR_TEST -Source Clipboard } | Should -Throw '*clipboard is empty*'
        $script:calls.Count | Should -Be 0
    }
    It '-WhatIf sets nothing and copies nothing' {
        $script:clip = 'untouched'
        New-OcrSecret OCR_TEST -WhatIf
        $script:calls.Count | Should -Be 0
        $script:clip | Should -Be 'untouched'
    }
    It 'reports a failed place, still sets the others, and throws' {
        Mock Invoke-OcrNative {
            [void]$script:calls.Add(@{ Args = $Arguments; StdIn = $StdIn })
            if ($Arguments -contains '--env') { [pscustomobject]@{ ExitCode = 1; StdOut = ''; StdErr = 'no such environment' } } else { Ok }
        }
        { New-OcrSecret OCR_TEST -Target repo, nope 3>$null } | Should -Throw '*1 of 2*'
        $script:calls.Count | Should -Be 2
    }
}

Describe 'Get-OcrSecret' {
    It 'lists names and dates only' {
        Mock Resolve-OcrRepo { 'acme/widgets' }
        Mock Write-Host {}
        Mock Invoke-OcrNative { Ok "A_TOKEN`t2026-12-01T00:00:00Z`nB_TOKEN`t2026-12-02T00:00:00Z`n" }
        $r = @(Get-OcrSecret -Target repo, stg-edge)
        $r.Count | Should -Be 4
        $r[0].Name | Should -Be 'A_TOKEN'
        $r[2].Place | Should -Be 'env:stg-edge'
        $r[0].PSObject.Properties.Name | Should -Not -Contain 'Value'
    }
}

Describe 'Remove-OcrSecret' {
    BeforeEach {
        $script:calls.Clear()
        Mock Resolve-OcrRepo { 'acme/widgets' }
        Mock Write-Host {}
        Mock Invoke-OcrNative { [void]$script:calls.Add(@{ Args = $Arguments }); Ok }
    }
    It 'deletes nothing when the typed name is wrong' {
        Mock Read-Host { 'nope' }
        Remove-OcrSecret OCR_TEST
        $script:calls.Count | Should -Be 0
    }
    It 'deletes from every place when the name is typed' {
        Mock Read-Host { 'OCR_TEST' }
        Remove-OcrSecret OCR_TEST -Target repo, stg-edge
        $script:calls.Count | Should -Be 2
        $script:calls[1].Args | Should -Be @('secret', 'delete', 'OCR_TEST', '-R', 'acme/widgets', '--env', 'stg-edge')
    }
    It '-Force skips the question' {
        Mock Read-Host { throw 'should not ask' }
        Remove-OcrSecret OCR_TEST -Force
        $script:calls.Count | Should -Be 1
    }
    It '-WhatIf deletes nothing and does not ask' {
        Mock Read-Host { throw 'should not ask' }
        Remove-OcrSecret OCR_TEST -WhatIf
        $script:calls.Count | Should -Be 0
    }
}
