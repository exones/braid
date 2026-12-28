# Pre-PR gate. Quick (npm run verify): tracked Markdown links and anchors,
# tracked-text LF/trailing whitespace, typecheck, build, and the tests
# scripts/Select-Tests.ps1 picks for the branch's changes (none, with no typecheck
# or build, when only docs changed or nothing changed). The pick is a suggestion:
# -List prints it with a reason per test and runs nothing else; -Tests a,b runs the docs
# gate, typecheck and build and then only those test files (no pick); -Base <ref> names
# the branch's base for the pick (else guessed from the branch name). -All runs every test
# in the quick gate. -Full
# (npm run verify:full, used by CI and releases) runs every test and also the Pester
# suites under test/pester (docs gate, install policy, Node toolchain, the release
# workflow's trusted-publishing shape and the other tooling) and the packed-install proof.
# Root dependencies stay on `npm ci`, which reads .npmrc. The install-policy fixture is a
# separate project and is not a root dependency.
# -Full -Part <i>/<n> is one machine's share of -Full (CI splits Windows over three): every part builds and runs every
# n-th test file; part 1 also runs the docs gate, the typecheck, Pester and the package proof, so each of those runs once.
# Stops on the first failed native command and returns that exit code.
# Does not call npm run verify. scripts/Test-Package.ps1 does not call this script.
# scripts/Test-Pester.ps1 and the suites under test/pester do not call this script.
#Requires -Version 7.6
[CmdletBinding(PositionalBinding = $false)]
param(
  [switch]$Full,
  [switch]$All,
  [switch]$List,
  [string[]]$Tests,
  [string]$Base,
  [string]$Part,
  [Parameter(ValueFromRemainingArguments = $true)][string[]]$Stray
)
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $false
Set-StrictMode -Version Latest

if ($env:BRAID_VERIFY_DEPTH -eq '1') {
  Write-Error 'scripts/Verify.ps1 must not invoke itself.'
  exit 1
}
$env:BRAID_VERIFY_DEPTH = '1'

$repoRoot = Split-Path -Parent $PSScriptRoot
Set-Location -LiteralPath $repoRoot

if ($Stray) {
  Write-Error "Unexpected argument(s): $($Stray -join ' '). Name several test files comma-separated: -Tests test/a.test.ts,test/b.test.ts"
  exit 1
}
# npm passes `-Tests a,b` through pwsh -File as one string: split on commas and spaces.
$explicit = @($Tests | ForEach-Object { $_ -split '[,\s]+' } | Where-Object { $_ })
# A list that came out empty (a quoting slip) would otherwise fall through to the picker, which can run every test.
if ($PSBoundParameters.ContainsKey('Tests') -and -not $explicit.Count) {
  Write-Error '-Tests is empty: name the files or drop the switch.'
  exit 1
}
$pickerArguments = @{ RepositoryRoot = $repoRoot }
if ($Base) { $pickerArguments.Base = $Base }
if ($List) {
  # Only the suggestion: no toolchain, docs gate, typecheck, build or tests.
  & (Join-Path $PSScriptRoot 'Select-Tests.ps1') @pickerArguments | Out-Null
  exit 0
}
if ($explicit.Count) {
  if ($Full -or $All) {
    Write-Error '-Tests cannot be combined with -Full or -All.'
    exit 1
  }
  $missing = @($explicit | Where-Object { -not (Test-Path -LiteralPath (Join-Path $repoRoot $_) -PathType Leaf) })
  if ($missing.Count) {
    Write-Error "-Tests: no such test file: $($missing -join ', ')"
    exit 1
  }
}
$partIndex = 0
if ($PSBoundParameters.ContainsKey('Part')) {
  if (-not $Full -or $Part -notmatch '^([1-9]\d{0,1})/([1-9]\d{0,1})$' -or [int]$Matches[1] -gt [int]$Matches[2]) {
    Write-Error "-Part needs -Full and <part>/<parts>, for example -Full -Part 2/3; got: $Part"
    exit 1
  }
  $partIndex = [int]$Matches[1]
}
# What runs once over all parts: everything but the build and the part's share of the tests.
$once = $partIndex -le 1
# Same order as the direct installer: PATH Node.js with bundled npm, then the shared pin.
. (Join-Path $PSScriptRoot 'Install-NodeToolchain.ps1')

function Invoke-VerifiedNative {
  param(
    [Parameter(Mandatory = $true)][string]$Executable,
    [Parameter(Mandatory = $true)][string[]]$Arguments
  )
  & $Executable @Arguments
  $code = $LASTEXITCODE
  if ($code -ne 0) {
    exit $code
  }
}

$bin = Resolve-BraidNodeToolchain
$separator = [System.IO.Path]::PathSeparator
$env:PATH = "$bin$separator$env:PATH"

$node = Join-Path $bin $(if ($IsWindows) { 'node.exe' } else { 'node' })
# npm.cmd and the Unix npm shim can delegate to a prefix npm from another install.
# Run the npm-cli.js that shipped in the selected Node.js directory.
$npmCliCandidates = @(
  (Join-Path $bin 'node_modules/npm/bin/npm-cli.js'),
  (Join-Path (Split-Path -Parent $bin) 'lib/node_modules/npm/bin/npm-cli.js')
)
$npmCli = $null
foreach ($candidate in $npmCliCandidates) {
  if (Test-Path -LiteralPath $candidate) {
    $npmCli = (Resolve-Path -LiteralPath $candidate).Path
    break
  }
}
if (-not (Test-Path -LiteralPath $node) -or $null -eq $npmCli) {
  Write-Error "Node.js toolchain is incomplete: $bin"
  exit 1
}

$nodeVersion = (& $node --version)
if ($LASTEXITCODE -ne 0) {
  exit $LASTEXITCODE
}
$npmVersion = (& $node $npmCli --version)
if ($LASTEXITCODE -ne 0) {
  exit $LASTEXITCODE
}
Write-Host "node $("$nodeVersion".Trim()) ($node)"
Write-Host "npm $("$npmVersion".Trim()) ($npmCli)"

$typescript = Join-Path $repoRoot 'node_modules/typescript/package.json'
if (-not (Test-Path -LiteralPath $typescript)) {
  Write-Error "Dependencies are not installed. Prepend '$bin' to PATH and run 'npm ci' from the repository root."
  exit 1
}

function Invoke-Script {
  param(
    [Parameter(Mandatory = $true)][string]$Label,
    [Parameter(Mandatory = $true)][string]$Relative
  )
  Write-Host $Label
  Invoke-VerifiedNative -Executable 'pwsh' -Arguments @('-NoProfile', '-File', (Join-Path $repoRoot $Relative))
}

Write-Host "verify: $(if ($Full) { 'full' } else { 'quick' })$(if ($partIndex) { ", part $Part" })"
if ($once) {
  Invoke-Script 'docs-gate: tracked Markdown links and tracked text' 'scripts/Test-DocsGate.ps1'
}

$selection = $null
if ($explicit.Count) {
  $selection = [pscustomobject]@{ Mode = 'picked'; Tests = $explicit }
} elseif (-not $Full -and -not $All) {
  $selection = & (Join-Path $PSScriptRoot 'Select-Tests.ps1') @pickerArguments
}
if ($null -ne $selection -and $selection.Mode -in 'docs', 'none') {
  exit 0
}
if ($once) {
  Invoke-VerifiedNative -Executable $node -Arguments @($npmCli, 'run', 'typecheck')
}
Invoke-VerifiedNative -Executable $node -Arguments @($npmCli, 'run', 'build')
# After the build: the installer's suite runs the built braid.
if ($Full -and $once) {
  Invoke-Script 'pester: PowerShell suites under test/pester' 'scripts/Test-Pester.ps1'
}
if ($partIndex) {
  Write-Host "test: shard $Part of every suite under test/"
  Invoke-VerifiedNative -Executable 'pwsh' -Arguments @('-NoProfile', '-File', (Join-Path $PSScriptRoot 'Test-Node.ps1'), "--test-shard=$Part")
} elseif ($null -eq $selection -or $selection.Mode -eq 'all') {
  Write-Host "test: every suite under test/"
  Invoke-VerifiedNative -Executable $node -Arguments @($npmCli, 'run', 'test')
} elseif ($selection.Tests.Count) {
  # The test runner with no files runs everything, so an empty pick runs nothing.
  Write-Host "test: $($selection.Tests.Count) $(if ($explicit.Count) { 'named' } else { 'picked' }) file(s)"
  # What `npm run test` runs, called directly: a long file list would not fit through npm's shell.
  Invoke-VerifiedNative -Executable 'pwsh' -Arguments (@('-NoProfile', '-File', (Join-Path $PSScriptRoot 'Test-Node.ps1')) + $selection.Tests)
}
if ($Full -and $once) {
  Invoke-Script 'package: packed install outside the checkout' 'scripts/Test-Package.ps1'
}
exit 0
