# `npm run test`: every suite under test/, or only the test files named as arguments (the quick gate passes the
# ones scripts/Select-Tests.ps1 picked) and any other argument handed to node --test. A named test file that doesn't exist stops the run.
# Outside CI the run gives way to the rest of the computer: node and everything it starts have a low priority (below normal
# on Windows, nice 10 elsewhere), and node runs at most 6 test files at once, half the cores under 12. A CI runner (`CI` set)
# runs only its own tests and keeps node's default.
# Every run gets its own empty temp folder (TEMP/TMP/TMPDIR); a test that leaves a `braid-*` item in it fails the
# run (the leak check), and the folder is removed. Git settings are pinned for every test (test/support/git-pin.ts).
#Requires -Version 7.6
param(
  [Parameter(ValueFromRemainingArguments)][string[]]$Files
)
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $false
Set-StrictMode -Version Latest

# Before anything starts: a mistyped name must not run every suite. An argument is a test file unless it is an option or
# the value of one of these (`--option=value` needs no list).
$valueOptions = '-C', '-r', '--conditions', '--env-file', '--import', '--require', '--test-concurrency', '--test-coverage-branches',
  '--test-coverage-exclude', '--test-coverage-functions', '--test-coverage-include', '--test-coverage-lines', '--test-global-setup',
  '--test-isolation', '--test-name-pattern', '--test-reporter', '--test-reporter-destination', '--test-rerun-failures',
  '--test-shard', '--test-skip-pattern', '--test-timeout'
$named = @()
$previous = ''
foreach ($argument in @($Files)) {
  if ($argument -and -not $argument.StartsWith('-') -and $previous -cnotin $valueOptions) {
    # node expands a glob itself; here it only has to match something.
    if (-not ((Test-Path -LiteralPath $argument) -or ($argument -match '[*?]' -and (Test-Path -Path $argument)))) {
      [Console]::Error.WriteLine("no such test file: $argument (nothing was run; give an option's value as --option=value)")
      exit 1
    }
    $named += $argument
  }
  $previous = $argument
}

$tempRoot = Join-Path ([System.IO.Path]::GetTempPath()) ("braid-test-run-" + [guid]::NewGuid().ToString('N').Substring(0, 12))
$null = New-Item -ItemType Directory -Path $tempRoot
$saved = @{}
foreach ($name in 'TEMP', 'TMP', 'TMPDIR') {
  $saved[$name] = [Environment]::GetEnvironmentVariable($name)
  [Environment]::SetEnvironmentVariable($name, $tempRoot)
}

$env:BRAID_TEST_LEAK_CHECK = '1'
# Each test gets 15 minutes (the slowest tests take a few minutes on a machine that runs ten gates at once, seconds on an idle one): a hung test then fails the gate by its name
# instead of leaving it silent until someone stops it; --test-force-exit ends a file's process once its tests are done, since a hung test's open handle would keep it alive (0157). BRAID_TEST_TIMEOUT_MS changes the limit.
$arguments = @('--test', '--test-reporter', 'spec', '--test-force-exit', "--test-timeout=$(if ($env:BRAID_TEST_TIMEOUT_MS) { $env:BRAID_TEST_TIMEOUT_MS } else { 900000 })")
if (-not $env:CI) {
  $cap = [Math]::Max(1, [Math]::Min(6, [int][Math]::Floor([Environment]::ProcessorCount / 2)))
  $arguments += "--test-concurrency=$cap"
}
# Options (`--test-name-pattern x`) pass through; with no test file or folder among the arguments, every suite runs.
$arguments += $Files
if (-not $named) {
  $arguments += 'test'
}
$code = 0
$priority = $null
try {
  # No extra process: on Windows what node starts inherits this process's class (only ever lowered here); elsewhere
  # `nice` turns into node.
  if (-not $env:CI -and $IsWindows) {
    $own = [System.Diagnostics.Process]::GetCurrentProcess()
    if ($own.PriorityClass -in 'Normal', 'AboveNormal', 'High', 'RealTime') {
      $priority = $own.PriorityClass
      $own.PriorityClass = 'BelowNormal'
    }
  }
  if (-not $env:CI -and -not $IsWindows) {
    & nice -n 10 node @arguments
  }
  else {
    & node @arguments
  }
  $code = $LASTEXITCODE
}
finally {
  if ($null -ne $priority) {
    $own.PriorityClass = $priority
  }
  foreach ($name in $saved.Keys) {
    [Environment]::SetEnvironmentVariable($name, $saved[$name])
  }
}
$leaks = @(Get-ChildItem -LiteralPath $tempRoot -Force -Filter 'braid-*' -ErrorAction SilentlyContinue)
if ($leaks.Count -gt 0) {
  if ($code -eq 0) {
    Write-Host "leak check: the tests left $($leaks.Count) braid-* item(s) in their temp folder:"
    $leaks | Select-Object -First 20 | ForEach-Object { Write-Host "  $($_.Name)" }
    $code = 1
  }
  else {
    # A test that failed (a file that didn't load, too) leaves its folders behind: the failure above is the news.
    Write-Host "leak check: the failed run also left $($leaks.Count) braid-* item(s) in its temp folder"
  }
}
Remove-Item -LiteralPath $tempRoot -Recurse -Force -ErrorAction SilentlyContinue
exit $code
