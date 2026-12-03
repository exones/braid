# `npm run test`: every suite under test/, or only the test files named as arguments (the quick gate passes the
# ones scripts/Select-Tests.ps1 picked) and any other argument handed to node --test, with node --test capped at half the cores, so one gate leaves room
# for the board. A CI runner (`CI` set) runs only its own tests and keeps node's default.
#Requires -Version 7.6
param(
  [Parameter(ValueFromRemainingArguments)][string[]]$Files
)
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $false
Set-StrictMode -Version Latest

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
& node @arguments
exit $LASTEXITCODE
