# Light docs check for a plan-only change (every changed file under braids/ or epics/).
# Runs what such a change can break: `braid check` (every brief, as the CLI does) and the offline
# relative-link check (scripts/check-markdown-links.mjs) on the changed Markdown files.
# CI runs it on the fast path of a pull request instead of the full suite (D0112.1).
# Needs `npm ci` and the compiled CLI (`npx tsc -p tsconfig.build.json`); it builds nothing itself.
# -Base and -Head are Git revisions: the files compared are `git diff --name-only <Base>...<Head>`.
# Without them it checks every Markdown file under braids/ and epics/.
#Requires -Version 7.6
[CmdletBinding()]
param(
  [string]$Base,
  [string]$Head = 'HEAD',
  [string]$RepositoryRoot
)

$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $false
Set-StrictMode -Version Latest

$toolRoot = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$repo = if ([string]::IsNullOrWhiteSpace($RepositoryRoot)) { $toolRoot } else { [System.IO.Path]::GetFullPath($RepositoryRoot) }
$failures = [System.Collections.Generic.List[string]]::new()

$cli = Join-Path $toolRoot 'dist/cli.js'
if (-not (Test-Path -LiteralPath $cli)) { [Console]::Error.WriteLine('plan-docs: dist/cli.js is missing; compile first (npx tsc -p tsconfig.build.json)'); exit 2 }

if ([string]::IsNullOrWhiteSpace($Base)) {
  $names = @(git -C $repo ls-files -- 'braids/*.md' 'epics/*.md')
} else {
  $names = @(git -C $repo diff --name-only --diff-filter=d "$Base...$Head" -- 'braids/*.md' 'epics/*.md')
}
if ($LASTEXITCODE -ne 0) { [Console]::Error.WriteLine('plan-docs: git could not list the files'); exit 2 }
$files = @($names | Where-Object { $_ -and (Test-Path -LiteralPath (Join-Path $repo $_)) })

Push-Location $repo
try {
  $out = & node $cli check 2>&1
  if ($LASTEXITCODE -ne 0) { $failures.Add("braid check failed:`n$($out -join "`n")") } else { Write-Output "braid check: ok" }
} finally { Pop-Location }

if ($files.Count -eq 0) {
  Write-Output 'links: no changed Markdown files'
} else {
  $checker = Join-Path $toolRoot 'scripts/check-markdown-links.mjs'
  $json = ($files -join "`n") | & node $checker $repo
  if ($LASTEXITCODE -ne 0) {
    $failures.Add('the link checker failed to run')
  } else {
    $issues = @($json | ConvertFrom-Json)
    foreach ($issue in $issues) { $failures.Add("$($issue.file): $($issue.reason)") }
    Write-Output "links: $($files.Count) files, $($issues.Count) problems"
  }
}

if ($failures.Count -gt 0) {
  foreach ($failure in $failures) { [Console]::Error.WriteLine("plan-docs: $failure") }
  exit 1
}
Write-Output 'plan-docs: passed'
