#Requires -Version 7.6
# scripts/Test-Node.ps1, what `npm run test` runs: the priority and the number of test files at once outside CI,
# a named test file that isn't there, and the exit code and temp folder of a failed run. A stand-in `node` records
# the arguments where no test has to run; the rest run the real one on a small test file under $TestDrive.

BeforeAll {
  $script:Script = (Resolve-Path (Join-Path $PSScriptRoot '../../scripts/Test-Node.ps1')).Path
  $script:Fake = Join-Path $TestDrive 'fake'
  New-Item -ItemType Directory -Path $script:Fake | Out-Null
  if ($IsWindows) {
    [System.IO.File]::WriteAllText((Join-Path $script:Fake 'node.cmd'), "@echo off`r`nif `"%1`"==`"--version`" (echo %FAKE_VERSION%& exit /b 0)`r`n>`"%FAKE_ARGS%`" echo %*`r`n")
  }
  else {
    $node = Join-Path $script:Fake 'node'
    [System.IO.File]::WriteAllText($node, "#!/bin/sh`nif [ `"`$1`" = --version ]; then echo `"`$FAKE_VERSION`"; exit 0; fi`necho `"`$*`" > `"`$FAKE_ARGS`"`n")
    & chmod +x $node
  }

  # One run of the script in $script:Work with these environment variables ($null removes one), then they are restored.
  function Invoke-TestNode {
    param([string[]]$Arguments = @(), [hashtable]$Environment = @{})
    $saved = @{}
    foreach ($name in $Environment.Keys) {
      $saved[$name] = [Environment]::GetEnvironmentVariable($name)
      [Environment]::SetEnvironmentVariable($name, $Environment[$name])
    }
    try {
      # Not `& pwsh`: outside Windows that would expand a pattern here, before the script sees it.
      $start = [System.Diagnostics.ProcessStartInfo]::new((Get-Command pwsh -CommandType Application | Select-Object -First 1).Source)
      foreach ($argument in @('-NoProfile', '-File', $script:Script) + $Arguments) { $start.ArgumentList.Add($argument) }
      $start.WorkingDirectory = $script:Work
      $start.RedirectStandardOutput = $true
      $start.RedirectStandardError = $true
      $process = [System.Diagnostics.Process]::Start($start)
      $errors = $process.StandardError.ReadToEndAsync()
      $output = $process.StandardOutput.ReadToEnd()
      $process.WaitForExit()
      return [pscustomobject]@{ Code = $process.ExitCode; Text = "$output`n$($errors.Result)" }
    }
    finally {
      foreach ($name in $saved.Keys) {
        [Environment]::SetEnvironmentVariable($name, $saved[$name])
      }
    }
  }

  # The same with the stand-in node first on PATH; Args is what it was given, $null when it never ran.
  function Invoke-WithFakeNode {
    param([string[]]$Arguments = @(), [string]$Ci, [int]$Cores = 8, [string]$Version = 'v26.13.0')
    $record = Join-Path $script:Work 'node-arguments.txt'
    $run = Invoke-TestNode $Arguments @{
      CI                     = $(if ($Ci) { $Ci } else { $null })
      DOTNET_PROCESSOR_COUNT = "$Cores"
      FAKE_ARGS              = $record
      FAKE_VERSION           = $Version
      PATH                   = "$($script:Fake)$([System.IO.Path]::PathSeparator)$env:PATH"
    }
    $given = if (Test-Path -LiteralPath $record) { (Get-Content -LiteralPath $record -Raw).Trim() -split '\s+' } else { $null }
    return [pscustomobject]@{ Code = $run.Code; Text = $run.Text; Args = $given }
  }
}

Describe 'Test-Node.ps1' {
  BeforeEach {
    $script:Work = Join-Path $TestDrive ([guid]::NewGuid().ToString('n'))
    New-Item -ItemType Directory -Path (Join-Path $script:Work 'test') | Out-Null
    Set-Content -LiteralPath (Join-Path $script:Work 'test/a.test.mjs') -Value ''
  }

  Context 'test files at once' {
    It 'runs <Expected> at once on <Cores> cores outside CI' -ForEach @(
      @{ Cores = 1; Expected = 1 }
      @{ Cores = 4; Expected = 2 }
      @{ Cores = 12; Expected = 6 }
      @{ Cores = 32; Expected = 6 }
    ) {
      $run = Invoke-WithFakeNode @('test/a.test.mjs') -Cores $Cores
      $run.Code | Should -Be 0 -Because $run.Text
      $run.Args | Should -Contain "--test-concurrency=$Expected"
    }

    It 'leaves the number to node in CI' {
      $run = Invoke-WithFakeNode @('test/a.test.mjs') -Ci 'true' -Cores 32
      $run.Code | Should -Be 0 -Because $run.Text
      @($run.Args -like '--test-concurrency*').Count | Should -Be 0
    }
  }

  Context 'forcing a test file to end' {
    # On Node.js 24 --test-force-exit loses a file's last results (nodejs/node#64833, #67149).
    It 'passes --test-force-exit on <Version>: <Forced>' -ForEach @(
      @{ Version = 'v24.22.0'; Forced = $false }
      @{ Version = 'v24.24.0'; Forced = $false }
      @{ Version = 'v26.13.0'; Forced = $true }
    ) {
      $run = Invoke-WithFakeNode @('test/a.test.mjs') -Version $Version
      $run.Code | Should -Be 0 -Because $run.Text
      ($run.Args -contains '--test-force-exit') | Should -Be $Forced
      @($run.Args -like '--test-timeout=*').Count | Should -Be 1
    }
  }

  Context 'the named test files' {
    It 'fails before node starts when <Name> does not exist' -ForEach @(
      @{ Name = 'test/nope.test.ts' }
      @{ Name = 'gate' }
    ) {
      $run = Invoke-WithFakeNode @('test/a.test.mjs', $Name)
      $run.Code | Should -Not -Be 0
      $run.Text | Should -Match ([regex]::Escape($Name))
      $run.Args | Should -BeNullOrEmpty
    }

    It 'passes options and their values through and adds no suite to the named file' {
      $run = Invoke-WithFakeNode @('--test-name-pattern', 'nothing.test.ts', '--test-only', 'test/a.test.mjs')
      $run.Code | Should -Be 0 -Because $run.Text
      $run.Args[-4..-1] | Should -Be @('--test-name-pattern', 'nothing.test.ts', '--test-only', 'test/a.test.mjs')
    }

    It 'takes what follows <Option> for its value' -ForEach @(
      @{ Option = '--env-file-if-exists' }
      @{ Option = '--test-random-seed' }
    ) {
      $run = Invoke-WithFakeNode @($Option, '1234', 'test/a.test.mjs')
      $run.Code | Should -Be 0 -Because $run.Text
      $run.Args[-3..-1] | Should -Be @($Option, '1234', 'test/a.test.mjs')
    }

    It 'runs every suite when only options are given' {
      $run = Invoke-WithFakeNode @('--test-name-pattern', 'x')
      $run.Code | Should -Be 0 -Because $run.Text
      ($run.Args[-3..-1] -replace '\\', '/') | Should -Be @('--test-name-pattern', 'x', 'test/a.test.mjs')
    }
  }

  Context 'patterns' {
    BeforeEach {
      New-Item -ItemType Directory -Path (Join-Path $script:Work 'test/sub') | Out-Null
      foreach ($name in 'a', 'c', 'sub/b') {
        Set-Content -LiteralPath (Join-Path $script:Work "test/$name.test.mjs") -Value @"
import { test } from 'node:test';
import { appendFileSync } from 'node:fs';
test('ran', () => appendFileSync(process.env.RAN, '$name\n'));
"@
      }
      $script:Ran = Join-Path $script:Work 'ran.txt'
    }

    It 'runs what <Pattern> matches and nothing else' -ForEach @(
      @{ Pattern = 'test/**/*.test.mjs'; Expected = 'a c sub/b' }
      @{ Pattern = 'test/{a,c}.test.mjs'; Expected = 'a c' }
      @{ Pattern = 'test/*.test.mjs'; Expected = 'a c' }
    ) {
      $run = Invoke-TestNode @($Pattern) @{ CI = $null; RAN = $script:Ran }
      $run.Code | Should -Be 0 -Because $run.Text
      (@(Get-Content -LiteralPath $script:Ran) | Sort-Object) -join ' ' | Should -Be $Expected
    }

    It 'fails before any test starts when <Pattern> matches nothing' -ForEach @(
      @{ Pattern = 'test/nope*.test.mjs' }
      @{ Pattern = 'test/**/nope.test.mjs' }
      @{ Pattern = 'test/{nope,none}.test.mjs' }
    ) {
      $run = Invoke-TestNode @('test/a.test.mjs', $Pattern) @{ CI = $null; RAN = $script:Ran }
      $run.Code | Should -Not -Be 0 -Because $run.Text
      $run.Text | Should -Match ([regex]::Escape($Pattern))
      Test-Path -LiteralPath $script:Ran | Should -BeFalse
    }
  }

  Context 'a run of a real test file' {
    BeforeAll {
      # The priority of the test file's process and of a process it starts, and its temp folder; FAIL fails it.
      $script:Probe = @'
import { test } from 'node:test';
import { execFileSync } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import os from 'node:os';
test('probe', () => {
  const child = Number(execFileSync(process.execPath, ['-p', "require('node:os').getPriority()"], { encoding: 'utf8' }));
  writeFileSync(process.env.PROBE_OUT, JSON.stringify({ own: os.getPriority(), child, temp: os.tmpdir() }));
  if (process.env.PROBE_FAIL) throw new Error('asked to fail');
});
'@
      # A hosted Windows runner is itself below normal, which the test file would inherit with or without the script.
      if ($IsWindows) {
        $script:Own = [System.Diagnostics.Process]::GetCurrentProcess()
        $script:Before = $script:Own.PriorityClass
        $script:Own.PriorityClass = 'Normal'
      }

      function Invoke-Probe {
        param([string]$Ci, [string]$Fail)
        Set-Content -LiteralPath (Join-Path $script:Work 'probe.test.mjs') -Value $script:Probe
        $out = Join-Path $script:Work 'probe.json'
        $run = Invoke-TestNode @('probe.test.mjs') @{
          CI        = $(if ($Ci) { $Ci } else { $null })
          PROBE_OUT = $out
          PROBE_FAIL = $(if ($Fail) { $Fail } else { $null })
        }
        Test-Path -LiteralPath $out | Should -BeTrue -Because $run.Text
        return [pscustomobject]@{ Code = $run.Code; Text = $run.Text; Seen = (Get-Content -LiteralPath $out -Raw | ConvertFrom-Json) }
      }
    }

    AfterAll {
      if ($IsWindows) {
        $script:Own.PriorityClass = $script:Before
      }
    }

    It 'gives the test processes a low priority outside CI' {
      [int](& node -p "require('node:os').getPriority()") | Should -BeLessThan 10 -Because 'else this proves nothing'
      $run = Invoke-Probe
      $run.Code | Should -Be 0 -Because $run.Text
      # 10 is os.constants.priority.PRIORITY_BELOW_NORMAL; a raised nice value on Linux.
      $run.Seen.own | Should -BeGreaterOrEqual 10
      $run.Seen.child | Should -BeGreaterOrEqual 10
    }

    It 'keeps the priority it was started with in CI' {
      $here = [int](& node -p "require('node:os').getPriority()")
      $run = Invoke-Probe -Ci 'true'
      $run.Code | Should -Be 0 -Because $run.Text
      $run.Seen.own | Should -Be $here
      $run.Seen.child | Should -Be $here
    }

    It 'gives the exit code of a failed run and removes its temp folder' {
      $run = Invoke-Probe -Fail '1'
      $run.Code | Should -Be 1 -Because $run.Text
      $run.Seen.temp | Should -Match 'braid-test-run-'
      Test-Path -LiteralPath $run.Seen.temp | Should -BeFalse
    }

    It 'fails a run that leaves a braid-* folder and lists what it holds' {
      Set-Content -LiteralPath (Join-Path $script:Work 'leak.test.mjs') -Value @'
import { test } from 'node:test';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
test('leaves a folder', () => {
  const left = mkdtempSync(join(tmpdir(), 'braid-left-'));
  mkdirSync(join(left, 'w/proj'), { recursive: true });
  mkdirSync(join(left, 'w/none'));
  writeFileSync(join(left, 'w/proj/click.json'), '');
  mkdirSync(join(left, 'many'));
  for (let i = 10; i < 40; i++) writeFileSync(join(left, `many/${i}`), '');
  mkdtempSync(join(tmpdir(), 'braid-bare-'));
});
'@
      $run = Invoke-TestNode @('leak.test.mjs') @{ CI = $null }
      $run.Code | Should -Be 1 -Because $run.Text
      $run.Text | Should -Match 'left 2 braid-\* item'
      $lines = @($run.Text -split '\r?\n')
      # The first 20 of the folder's 32 paths.
      $lines | Should -Contain '    many/10'
      $lines | Should -Contain '    many/29'
      $lines | Should -Not -Contain '    many/30'
      $lines | Should -Contain '    ... 12 more'
      $lines | Should -Contain '    (empty)'
    }

    It 'names the files and empty folders, relative to the folder left' {
      Set-Content -LiteralPath (Join-Path $script:Work 'leak.test.mjs') -Value @'
import { test } from 'node:test';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
test('leaves a folder', () => {
  const left = mkdtempSync(join(tmpdir(), 'braid-left-'));
  mkdirSync(join(left, 'w/proj'), { recursive: true });
  mkdirSync(join(left, 'w/none'));
  writeFileSync(join(left, 'w/proj/click.json'), '');
});
'@
      $run = Invoke-TestNode @('leak.test.mjs') @{ CI = $null }
      $run.Code | Should -Be 1 -Because $run.Text
      $lines = @($run.Text -split '\r?\n')
      $lines | Should -Contain '    w/proj/click.json'
      $lines | Should -Contain '    w/none'
      $lines | Should -Not -Contain '    w/proj'
    }
  }

  Context 'a shard' {
    BeforeEach {
      foreach ($name in 'b', 'c', 'd', 'e') {
        Set-Content -LiteralPath (Join-Path $script:Work "test/$name.test.mjs") -Value ''
      }
    }

    It 'splits every test file over the parts, each in exactly one, and keeps the options' {
      $seen = @()
      foreach ($part in 1..3) {
        $run = Invoke-WithFakeNode @("--test-shard=$part/3", '--test-only')
        $run.Code | Should -Be 0 -Because $run.Text
        $run.Args | Should -Contain '--test-only'
        @($run.Args -like '--test-shard*').Count | Should -Be 0
        $files = @($run.Args -like '*.test.mjs' | ForEach-Object { $_ -replace '\\', '/' })
        $run.Text | Should -Match "shard $part/3: $($files.Count) of 5 test file"
        $seen += $files
      }
      ($seen | Sort-Object) | Should -Be @('test/a.test.mjs', 'test/b.test.mjs', 'test/c.test.mjs', 'test/d.test.mjs', 'test/e.test.mjs')
    }

    It 'takes the value as a separate argument too' {
      $run = Invoke-WithFakeNode @('--test-shard', '2/2')
      $run.Code | Should -Be 0 -Because $run.Text
      @($run.Args -like '*.test.mjs').Count | Should -Be 2
    }

    It 'fails before node starts for <Shard>' -ForEach @(
      @{ Shard = '6/6' }
      @{ Shard = '0/3' }
      @{ Shard = '4/3' }
      @{ Shard = '2' }
    ) {
      $run = Invoke-WithFakeNode @("--test-shard=$Shard")
      $run.Code | Should -Not -Be 0
      $run.Args | Should -BeNullOrEmpty
    }
  }
}
