# Light docs check for a plan-only change (every changed file under braids/ or epics/).
# Runs what such a change can break: `braid check` (every brief, as the CLI does), the docs gate's
# CR and trailing-whitespace check on the changed files under braids/ and epics/, and the offline
# relative-link check (scripts/check-markdown-links.mjs) on the changed Markdown files. A deleted or
# renamed file there can break a link anywhere, so then every tracked Markdown file is link-checked
# (without inspiration/ and what scripts/markdown-link-exclusions.json freezes or excludes).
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

# The whitespace check, as the docs gate does it (git finds it; -I skips binary files, the pathspec files whose text attribute is unset).
$paths = @('braids', 'epics')
if (-not [string]::IsNullOrWhiteSpace($Base)) {
  $paths = @(git -C $repo -c core.quotePath=false diff --name-only --diff-filter=d "$Base...$Head" -- braids epics | ForEach-Object { ":(literal)$_" })
  if ($LASTEXITCODE -ne 0) { [Console]::Error.WriteLine('plan-docs: git could not list the files'); exit 2 }
}
for ($at = 0; $at -lt $paths.Count; $at += 100) {
  $chunk = $paths[$at..([Math]::Min($at + 99, $paths.Count - 1))]
  # Exit code 1: nothing matches. One record per line: path NUL line number NUL content.
  $found = @(git -C $repo grep --no-color -I -z -n -P -e '[ \t\r]$' -- @chunk ':(exclude,attr:-text)')
  if ($LASTEXITCODE -gt 1) { [Console]::Error.WriteLine('plan-docs: git could not search the files'); exit 2 }
  foreach ($record in ($found | Where-Object { $_.Contains("`0") })) {
    $parts = $record.Split("`0")
    $failures.Add("trailing whitespace or CR line ending in $($parts[0]):$($parts[1])")
  }
}

# A deleted or renamed file breaks links that the changed files don't name.
$frozen = @()
$exclusions = @()
$moved = @()
if (-not [string]::IsNullOrWhiteSpace($Base)) {
  $moved = @(git -C $repo diff --name-only --diff-filter=DR "$Base...$Head" -- braids epics)
  if ($LASTEXITCODE -ne 0) { [Console]::Error.WriteLine('plan-docs: git could not list the files'); exit 2 }
}
if ($moved.Count -gt 0) {
  $config = Join-Path $repo 'scripts/markdown-link-exclusions.json'
  if (Test-Path -LiteralPath $config) {
    $parsed = Get-Content -LiteralPath $config -Raw | ConvertFrom-Json
    if ($parsed.PSObject.Properties.Name -contains 'frozen') { $frozen = @($parsed.frozen) }
    if ($parsed.PSObject.Properties.Name -contains 'exclusions') { $exclusions = @($parsed.exclusions) }
  }
  $files = @(git -C $repo -c core.quotePath=false ls-files -- '*.md' | Where-Object {
      $file = $_
      $file -notlike 'inspiration/*' -and (Test-Path -LiteralPath (Join-Path $repo $file)) -and
      -not ($frozen | Where-Object { if ($_.EndsWith('/')) { $file.StartsWith($_) } else { $file -ceq $_ } })
    })
  Write-Output "links: $($moved.Count) files deleted or renamed, so every Markdown file is checked"
}

if ($files.Count -eq 0) {
  Write-Output 'links: no changed Markdown files'
} else {
  $checker = Join-Path $toolRoot 'scripts/check-markdown-links.mjs'
  $json = ($files -join "`n") | & node $checker $repo
  if ($LASTEXITCODE -ne 0) {
    $failures.Add('the link checker failed to run')
  } else {
    $issues = @($json | ConvertFrom-Json | Where-Object {
        $issue = $_
        -not ($exclusions | Where-Object { $_.source -ceq $issue.file -and $issue.reason.Replace('\', '/').Contains($_.reasonIncludes) })
      })
    foreach ($issue in $issues) { $failures.Add("$($issue.file): $($issue.reason)") }
    Write-Output "links: $($files.Count) files, $($issues.Count) problems"
  }
}

if ($failures.Count -gt 0) {
  foreach ($failure in $failures) { [Console]::Error.WriteLine("plan-docs: $failure") }
  exit 1
}
Write-Output 'plan-docs: passed'
