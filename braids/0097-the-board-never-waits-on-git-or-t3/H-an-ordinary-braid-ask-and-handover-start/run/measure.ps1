#requires -Version 7.6
<#
Counts the git processes of braid's commands in a used clone (0097/H), after 0097/C's run/measure.ps1.
Per run: a fresh clone of one seed with a local bare remote, a fresh home folder, the same command once (traced: "fresh"),
then the counted command in the same clone ("used"), whose .braid/ holds what the first one left.
Builds and commands run one at a time, in random order. GIT_TRACE2_EVENT writes one file per git process.
  measure.ps1 -Builds main=<folder with dist/>,branch=<folder with dist/> -Source <repo to seed from> -Work <scratch on C:> [-Runs 3]
#>
param([Parameter(Mandatory)][string[]]$Builds, [Parameter(Mandatory)][string]$Source, [Parameter(Mandatory)][string]$Work,
  [int]$Runs = 3, [string[]]$Only, [string]$Checkout = 'main', [string]$Item = '0097/C')
$ErrorActionPreference = 'Stop'
$cliOf = [ordered]@{}
foreach ($b in $Builds) { $n, $p = $b -split '=', 2; $cliOf[$n] = (Resolve-Path $p).Path }
$handoverScript = Join-Path $PSScriptRoot '../../C-braid-ask-and-the-request-writes-start/run/handover.mjs' | Resolve-Path
New-Item -ItemType Directory -Force $Work | Out-Null; $Work = (Resolve-Path $Work).Path
function Invoke-Git([string[]]$a) { $o = & git @a 2>&1; if ($LASTEXITCODE) { throw "git $($a -join ' '): $o" }; $o }
$seed = Join-Path $Work 'seed.git'
if (-not (Test-Path $seed)) {
  Invoke-Git @('clone', '--quiet', '--bare', '--local', (Resolve-Path $Source).Path, $seed) | Out-Null
  Invoke-Git @('-C', $seed, 'fetch', '--quiet', (Resolve-Path $Source).Path, '+refs/remotes/origin/*:refs/heads/*') | Out-Null
  & git -C $seed symbolic-ref -d refs/heads/HEAD 2>$null
  Invoke-Git @('-C', $seed, 'symbolic-ref', 'HEAD', 'refs/heads/main') | Out-Null
}
"seed: main $(Invoke-Git @('-C', $seed, 'rev-parse', 'main')) braid-requests $(Invoke-Git @('-C', $seed, 'rev-parse', 'braid-requests'))"
$node = (& node -p 'process.execPath')
$env:PATH = (($env:PATH -split ';') | Where-Object { $_ -and $_ -notmatch '\\\.t3\\' }) -join ';'
Get-ChildItem env: | Where-Object Name -match '^(T3|GITHUB_|GH_)' | ForEach-Object { Remove-Item "env:$($_.Name)" }
$env:GH_TOKEN = 'dummy'
$thread = '11111111-2222-3333-4444-555555555555'
$env:T3CODE_THREAD_ID = $thread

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
  if ($Checkout -ne 'main') { Invoke-Git @('-C', $repo, 'switch', '--quiet', $Checkout) | Out-Null }
  # No counted command may reach a real remote: the only remote is the case's own bare repository.
  $remotes = @(Invoke-Git @('-C', $repo, 'remote'))
  $url = [IO.Path]::GetFullPath((Invoke-Git @('-C', $repo, 'remote', 'get-url', '--push', 'origin')))
  if ($remotes.Count -ne 1 -or $url -ne [IO.Path]::GetFullPath($origin)) { throw "unexpected remote: $remotes $url" }
  Set-Content (Join-Path $case 'ctx.md') 'A measurement probe; nothing is asked.'
  $case
}
function Invoke-Braid([string]$cli, [string]$repo, [string[]]$a) {
  Push-Location $repo
  try { $out = & $node (Join-Path $cli 'dist/cli.js') @a 2>&1 | Out-String; [pscustomobject]@{ code = $LASTEXITCODE; out = $out } }
  finally { Pop-Location }
}
function Get-Handle([string]$out) { if ($out -notmatch '(?m)^(\S+) 0097\S*:') { throw "no handle in: $out" }; $Matches[1] }
function Invoke-Ok([string]$cli, [string]$repo, [string[]]$a) { $r = Invoke-Braid $cli $repo $a; if ($r.code) { throw "braid $($a -join ' '): $($r.out)" }; $r }
function Get-AskArgs([string]$case, [string]$kind, [string]$text) { @('ask', '0097', $text, '--kind', $kind, '--context-file', (Join-Path $case 'ctx.md'), '--thread', $thread) }
# Read before any trace starts: the script's own git calls are not counted.
$branch = (Invoke-Git @('-C', $seed, 'for-each-ref', '--format=%(refname:short)', "refs/heads/braid/$Item-*"))
$head = Invoke-Git @('-C', $seed, 'rev-parse', "refs/heads/$branch")
function Invoke-Handover([string]$cli, [string]$case, [string]$repo) {
  $out = & $node $handoverScript $cli $repo $branch $head $thread (Join-Path $case 'ctx.md') 2>&1 | Out-String
  if ($LASTEXITCODE) { throw "handover: $out" }
  [pscustomobject]@{ code = 0; out = $out }
}
# Runs a command with git traced into $case/<state>; returns the process count and writes the argv list and the output of run 1.
function Measure-Call([string]$case, [string]$key, [string]$state, [int]$run, [scriptblock]$call) {
  $trace = Join-Path $case $state; New-Item -ItemType Directory $trace | Out-Null
  $load = (Get-CimInstance Win32_Processor | Measure-Object LoadPercentage -Average).Average
  $free = [math]::Round((Get-PSDrive C).Free / 1GB)
  $caches = if (Test-Path (Join-Path $case 'repo/.braid')) { @(Get-ChildItem (Join-Path $case 'repo/.braid') -Recurse -File -Name | Sort-Object) -join ' ' } else { '' }
  $env:GIT_TRACE2_EVENT = $trace.Replace('\', '/')
  try { $r = & $call } finally { Remove-Item env:GIT_TRACE2_EVENT }
  if ($r.code) { throw "$key $state exit $($r.code): $($r.out)" }
  $files = @(Get-ChildItem $trace -File)
  if ($run -eq 1) {
    $argvs = $files | Sort-Object Name | ForEach-Object {
      $start = Get-Content $_.FullName | Where-Object { $_ -match '"event":"start"' } | Select-Object -First 1
      if ($start) { $j = $start | ConvertFrom-Json; ('  ' * ($j.sid.Split('/').Count - 1)) + (($j.argv | Select-Object -Skip 1) -join ' ') } else { "(no start: $($_.Name))" }
    }
    Set-Content (Join-Path $Work "$key-$state.argv.txt") $argvs
    Set-Content (Join-Path $Work "$key-$state.out.txt") $r.out
  }
  [pscustomobject]@{ processes = $files.Count; load = $load; free = $free; caches = $caches; out = $r.out }
}

$commands = 'ask-decision', 'handover', 'answer', 'withdraw' | Where-Object { -not $Only -or $_ -in $Only }
$matrix = foreach ($run in 1..$Runs) { foreach ($c in $commands) { foreach ($b in $cliOf.Keys) { [pscustomobject]@{ run = $run; command = $c; build = $b } } } }
$rows = @(); $order = 0
foreach ($m in ($matrix | Sort-Object { Get-Random })) {
  $order++
  $cli = $cliOf[$m.build]; $key = "$($m.build)-$($m.command)"
  $case = New-Case "$key-$($m.run)"; $repo = Join-Path $case 'repo'
  # Each command twice in one clone: the first leaves the caches, the second is the counted one.
  $measured = @{}
  foreach ($state in 'fresh', 'used') {
    $text = "Probe $state"
    $a = switch ($m.command) {
      'ask-decision' { Get-AskArgs $case 'decision' $text }
      'handover' { @() }
      default {
        $h = Get-Handle (Invoke-Ok $cli $repo (Get-AskArgs $case 'fyi' $text)).out
        if ($m.command -eq 'answer') { @('answer', $h, 'ok', '--thread', $thread) } else { @('withdraw', $h, '--why', 'probe') }
      }
    }
    $call = if ($m.command -eq 'handover') { { Invoke-Handover $cli $case $repo } } else { { Invoke-Braid $cli $repo $a } }
    $measured[$state] = Measure-Call $case $key $state $m.run $call
    # The first handover is closed again (uncounted), so the counted one opens a request as the first did.
    if ($state -eq 'fresh' -and $m.command -eq 'handover') {
      if ($measured[$state].out -notmatch "(?m)^(\S+) $([regex]::Escape($Item)):") { throw "no handle: $($measured[$state].out)" }
      Invoke-Ok $cli $repo @('withdraw', $Matches[1], '--why', 'probe') | Out-Null
    }
  }
  $fresh = $measured.fresh; $used = $measured.used
  $rows += [pscustomobject]@{ order = $order; build = $m.build; command = $m.command; run = $m.run; fresh = $fresh.processes; used = $used.processes; load = $used.load; freeGB = $used.free; cachesBeforeUsed = $used.caches }
  "$order $key run $($m.run): fresh $($fresh.processes) used $($used.processes) load $($used.load)"
  Remove-Item -Recurse -Force $case
}
$rows | Sort-Object build, command, run | Export-Csv -Append (Join-Path $Work 'counts.csv')
