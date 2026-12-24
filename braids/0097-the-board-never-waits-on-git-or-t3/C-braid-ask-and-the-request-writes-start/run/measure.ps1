#requires -Version 7.6
<#
Counts the git processes braid's commands start, and their wall time (0097/C).
Every case starts from a fresh clone of one seed (a bare repository holding the source repository's branches and origin branches),
with a local bare remote, so no run touches GitHub's braid-requests. GIT_TRACE2_EVENT writes one file per git process
(git's own children included). HOME and friends point into the case folder; T3 is taken off PATH; gh runs with a dummy token.
  measure.ps1 -Cli <build folder with dist/> -Source <repository to seed from> -Work <scratch folder> -Label main [-Runs 3]
#>
param([Parameter(Mandatory)][string]$Cli, [Parameter(Mandatory)][string]$Source, [Parameter(Mandatory)][string]$Work,
  [Parameter(Mandatory)][string]$Label, [int]$Runs = 3, [string[]]$Only)
$ErrorActionPreference = 'Stop'
$Cli = (Resolve-Path $Cli).Path; New-Item -ItemType Directory -Force $Work | Out-Null; $Work = (Resolve-Path $Work).Path
function Invoke-Git([string[]]$a) { $o = & git @a 2>&1; if ($LASTEXITCODE) { throw "git $($a -join ' '): $o" }; $o }
$seed = Join-Path $Work 'seed.git'
if (-not (Test-Path $seed)) {
  Invoke-Git @('clone', '--quiet', '--bare', '--local', $Source, $seed) | Out-Null
  Invoke-Git @('-C', $seed, 'fetch', '--quiet', (Resolve-Path $Source).Path, '+refs/remotes/origin/*:refs/heads/*') | Out-Null
  & git -C $seed symbolic-ref -d refs/heads/HEAD 2>$null
  Invoke-Git @('-C', $seed, 'symbolic-ref', 'HEAD', 'refs/heads/main') | Out-Null
}
"seed: main $(Invoke-Git @('-C', $seed, 'rev-parse', 'main')) braid-requests $(Invoke-Git @('-C', $seed, 'rev-parse', 'braid-requests'))"
$node = (& node -p 'process.execPath')
$env:PATH = (($env:PATH -split ';') | Where-Object { $_ -and $_ -notmatch '\\\.t3\\' }) -join ';'
Get-ChildItem env: | Where-Object Name -match '^(T3|GITHUB_|GH_)' | ForEach-Object { Remove-Item "env:$($_.Name)" }
$env:GH_TOKEN = 'dummy'
$env:T3CODE_THREAD_ID = '11111111-2222-3333-4444-555555555555'

function New-Case([string]$name) {
  $case = Join-Path $Work "case-$name"
  if (Test-Path $case) { Remove-Item -Recurse -Force $case }
  New-Item -ItemType Directory $case, (Join-Path $case 'home') | Out-Null
  foreach ($v in 'HOME', 'USERPROFILE', 'APPDATA', 'LOCALAPPDATA', 'XDG_CONFIG_HOME') { Set-Item "env:$v" (Join-Path $case 'home') }
  Set-Content (Join-Path $case 'home/.gitconfig') "[user]`n`tname = probe`n`temail = probe@example.invalid"
  New-Item -ItemType Directory (Join-Path $case 'home/.braid') | Out-Null
  Set-Content (Join-Path $case 'home/.braid/t3.json') '{"access":"cli"}'
  $origin = Join-Path $case 'origin.git'; $repo = Join-Path $case 'repo'
  Invoke-Git @('clone', '--quiet', '--mirror', '--local', $seed, $origin) | Out-Null
  Invoke-Git @('clone', '--quiet', '--local', $origin, $repo) | Out-Null
  Invoke-Git @('-C', $repo, 'branch', '--quiet', 'braid-requests', 'origin/braid-requests') | Out-Null
  Set-Content (Join-Path $case 'ctx.md') 'A measurement probe; nothing is asked.'
  $case
}
function Invoke-Braid([string]$repo, [string[]]$a) {
  Push-Location $repo
  try { $out = & $node (Join-Path $Cli 'dist/cli.js') @a 2>&1 | Out-String; [pscustomobject]@{ code = $LASTEXITCODE; out = $out } }
  finally { Pop-Location }
}
function Get-Handle([string]$out) { if ($out -notmatch '(?m)^(\S+) 0097\S*:') { throw "no handle in: $out" }; $Matches[1] }
$thread = '11111111-2222-3333-4444-555555555555'
$ask = { param($case) @('ask', '0097', 'Probe', '--kind', 'fyi', '--context-file', (Join-Path $case 'ctx.md'), '--thread', $thread) }
$opened = { param($case, $repo) $r = Invoke-Braid $repo (& $ask $case); if ($r.code) { throw $r.out }; Get-Handle $r.out }
$cases = [ordered]@{
  ask      = { param($case, $repo) & $ask $case }
  answer   = { param($case, $repo) @('answer', (& $opened $case $repo), 'ok', '--thread', $thread) }
  withdraw = { param($case, $repo) @('withdraw', (& $opened $case $repo), '--why', 'probe') }
  eta      = { param($case, $repo) @('eta', (& $opened $case $repo), '2h') }
  handover = { param($case, $repo) @() }
  'wait-until' = { param($case, $repo) @('wait', '0097', '--until', '2h', '--thread', $thread) }
  'wait-pm'    = { param($case, $repo) @('wait', '0097', 'a slot', '--for', 'pm', '--thread', $thread) }
  'edit-status' = { param($case, $repo) Invoke-Git @('-C', $repo, 'switch', '--quiet', 'braid/0097/C-braid-ask-and-the-request-writes-start') | Out-Null; @('edit', '0097/C', '--status', 'Working') }
  next     = { param($case, $repo) @('next', '0097') }
}
$rows = @()
foreach ($name in $cases.Keys) {
  if ($Only -and $name -notin $Only) { continue }
  foreach ($run in 1..$Runs) {
    $case = New-Case $name; $repo = Join-Path $case 'repo'
    $a = & $cases[$name] $case $repo
    $trace = Join-Path $case 'trace'; New-Item -ItemType Directory $trace | Out-Null
    $load = (Get-CimInstance Win32_Processor).LoadPercentage
    $env:GIT_TRACE2_EVENT = $trace.Replace('\', '/')
    $sw = [Diagnostics.Stopwatch]::StartNew()
    if ($name -eq 'handover') {
      $branch = 'braid/0097/C-braid-ask-and-the-request-writes-start'
      $head = (& git -C $seed rev-parse "refs/heads/$branch")
      $out = & $node (Join-Path $PSScriptRoot 'handover.mjs') $Cli $repo $branch $head $thread (Join-Path $case 'ctx.md') 2>&1 | Out-String
      $r = [pscustomobject]@{ code = $LASTEXITCODE; out = $out }
    } else { $r = Invoke-Braid $repo $a }
    $sw.Stop()
    Remove-Item env:GIT_TRACE2_EVENT
    $argvs = Get-ChildItem $trace -File | Sort-Object Name | ForEach-Object {
      $start = Get-Content $_.FullName | Where-Object { $_ -match '"event":"start"' } | Select-Object -First 1
      if ($start) { $j = $start | ConvertFrom-Json; ('  ' * ($j.sid.Split('/').Count - 1)) + (($j.argv | Select-Object -Skip 1) -join ' ') } else { "(no start: $($_.Name))" }
    }
    $files = @(Get-ChildItem $trace -File).Count
    $rows += [pscustomobject]@{ label = $Label; command = $name; run = $run; processes = $files; seconds = [math]::Round($sw.Elapsed.TotalSeconds, 1); load = $load; exit = $r.code }
    $rows[-1] | Format-Table -HideTableHeaders | Out-String | ForEach-Object Trim
    if ($run -eq 1) {
      Set-Content (Join-Path $Work "$Label-$name.argv.txt") $argvs
      Set-Content (Join-Path $Work "$Label-$name.out.txt") $r.out
    }
    Remove-Item -Recurse -Force $case
  }
}
$rows | Export-Csv -NoTypeInformation -Append (Join-Path $Work "$Label.csv")
