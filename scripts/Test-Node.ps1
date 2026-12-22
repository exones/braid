# `npm run test`: every suite under test/, or only the test files named as arguments (the quick gate passes the
# ones scripts/Select-Tests.ps1 picked) and any other argument handed to node --test, with node --test capped at half the cores, so one gate leaves room
# for the board. A CI runner (`CI` set) runs only its own tests and keeps node's default.
# Every run gets its own empty temp folder (TEMP/TMP/TMPDIR); a test that leaves a `braid-*` item in it fails the
# run (the leak check), and the folder is removed. Git settings are pinned for every test (test/support/git-pin.ts).
#Requires -Version 7.6
param(
  [Parameter(ValueFromRemainingArguments)][string[]]$Files
)
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $false
Set-StrictMode -Version Latest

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
  $cap = [Math]::Max(1, [int][Math]::Floor([Environment]::ProcessorCount / 2))
  $arguments += "--test-concurrency=$cap"
}
# Options (`--test-name-pattern x`) pass through; with no test file or folder among the arguments, every suite runs.
$arguments += $Files
if (-not ($Files | Where-Object { $_ -and -not $_.StartsWith('-') -and (Test-Path -LiteralPath $_) })) {
  $arguments += 'test'
}
$code = 0
try {
  & node @arguments
  $code = $LASTEXITCODE
}
finally {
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
