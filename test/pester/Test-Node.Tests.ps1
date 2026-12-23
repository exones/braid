#Requires -Version 7.6
# scripts/Test-Node.ps1, what `npm run test` runs: the priority and the number of test files at once outside CI,
# a named test file that isn't there, and the exit code and temp folder of a failed run. A stand-in `node` records
# the arguments where no test has to run; the rest run the real one on a small test file under $TestDrive.

BeforeAll {
  $script:Script = (Resolve-Path (Join-Path $PSScriptRoot '../../scripts/Test-Node.ps1')).Path
  $script:Fake = Join-Path $TestDrive 'fake'
  New-Item -ItemType Directory -Path $script:Fake | Out-Null
  if ($IsWindows) {
    [System.IO.File]::WriteAllText((Join-Path $script:Fake 'node.cmd'), "@echo off`r`n>`"%FAKE_ARGS%`" echo %*`r`n")
  }
  else {
    $node = Join-Path $script:Fake 'node'
    [System.IO.File]::WriteAllText($node, "#!/bin/sh`necho `"`$*`" > `"`$FAKE_ARGS`"`n")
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
    Push-Location -LiteralPath $script:Work
    try {
      $output = & pwsh -NoProfile -File $script:Script @Arguments 2>&1
      return [pscustomobject]@{ Code = $LASTEXITCODE; Text = ($output -join "`n") }
    }
    finally {
      Pop-Location
      foreach ($name in $saved.Keys) {
        [Environment]::SetEnvironmentVariable($name, $saved[$name])
      }
    }
  }

  # The same with the stand-in node first on PATH; Args is what it was given, $null when it never ran.
  function Invoke-WithFakeNode {
    param([string[]]$Arguments = @(), [string]$Ci, [int]$Cores = 8)
    $record = Join-Path $script:Work 'node-arguments.txt'
    $run = Invoke-TestNode $Arguments @{
      CI                     = $(if ($Ci) { $Ci } else { $null })
      DOTNET_PROCESSOR_COUNT = "$Cores"
      FAKE_ARGS              = $record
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

  Context 'the named test files' {
    It 'fails before node starts when <Name> does not exist' -ForEach @(
      @{ Name = 'test/nope.test.ts' }
      @{ Name = 'gate' }
      @{ Name = 'test/nope*.test.mjs' }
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

    It 'runs every suite when only options are given' {
      $run = Invoke-WithFakeNode @('--test-name-pattern', 'x')
      $run.Code | Should -Be 0 -Because $run.Text
      $run.Args[-3..-1] | Should -Be @('--test-name-pattern', 'x', 'test')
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
  }
}
