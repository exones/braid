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
$arguments = @('--test', '--test-reporter', 'spec')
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
  Write-Host "leak check: the tests left $($leaks.Count) braid-* item(s) in their temp folder:"
  $leaks | Select-Object -First 20 | ForEach-Object { Write-Host "  $($_.Name)" }
  if ($code -eq 0) { $code = 1 }
}
Remove-Item -LiteralPath $tempRoot -Recurse -Force -ErrorAction SilentlyContinue
exit $code
