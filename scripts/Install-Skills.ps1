# Installs the braid skills (.agents/skills/braid and braid-*) from a committed Git ref
# into each agent host's personal skills folder, so every project can use them.
# The copying is `braid skills install`'s (src/commands/skills.ts), run by the braid
# this script has just installed, or with -SkipCli by the one on PATH: the script
# exports the ref's skills, stamps each with .braid-install.json (the ref and the
# commit) and passes that folder with --from, so whichever braid runs, the ref's
# files are installed. Installed skills change only when this script runs again;
# uncommitted edits are never installed. A target folder without the stamp is not
# ours and is left alone unless -Force is given; the script checks that itself
# too, before it stops the board. It needs node (the version in package.json),
# npm and git, and says at the start which one is missing. The default host folders are Cursor, Codex, Claude, Antigravity
# (~/.gemini/config/skills and the older ~/.gemini/antigravity/skills), Gemini CLI
# (~/.gemini/skills) and braid's own; -Target replaces them; separate several
# folders with the path separator (';' on Windows, ':' elsewhere).
# It also builds the braid CLI from the same ref (npm ci, npm run build, npm
# pack) and installs the tarball globally (npm install -g), then checks that
# `braid --version` prints that version and that `braid wait 9999` exits 2. A
# Volta launcher is replaced with one that runs the Node.js selected here, by its
# full path (see docs). The version goes into the stamp.
# A board task installed with `braid board service install` holds files of the
# install it runs, so the update runs `braid board service stop --if-installed`
# first (it disables the task, so it cannot come back midway) and
# `braid board service start --if-installed` once the CLI and the skills are
# installed; both print nothing without a task or off Windows. An installed braid
# that cannot stop it (missing, broken, or older than `stop`) leaves that to the
# freshly built one, before `npm install -g`. A ref whose braid has no
# `skills install --from` is refused before the board is stopped and anything is
# replaced; that ref's own script installs it. After a failure the task is not
# started, so never on a half-built install (the one exception is below, where
# nothing of the install has changed), and the error says whether the board
# still runs or the task is disabled, with the schtasks commands that start it with
# any braid; it says nothing about a board when there is no task. Right before
# `npm install -g`, processes that run the installed package's own cli.js (found
# beside the `braid` on PATH) would keep the package folder in use: one left
# serving the board after the stop is stopped with its
# children, any other braid command is waited for. One still running after
# -WaitSeconds stops the install before `npm install -g`, so the installed braid
# is as it was: the error names each command and its process, and a board task
# that was enabled before this run is started again (a disabled one stays so).
# A failed `npm install -g` is tried twice more (-RetrySeconds
# apart) before it fails, naming the processes still in the way. No checkout's
# board, other task or other process is touched. A child counts only if it was
# created no earlier than its parent (a reused id can name a dead parent), and
# each process is read again right before its stop: when in doubt, it is left.
# Without -Ref it runs `git fetch origin main` and installs origin/main, never
# the local main, which can be stale. -Ref origin/<branch> fetches that branch
# first and a failed fetch stops the install; any other ref (a local branch, a
# tag, a commit) is installed as it is.
# -ListTargets prints the target folders and exits before any git, npm or file
# work (a test seam: it cannot install). -SkipCli leaves the CLI alone. -NpmCommand, -BraidCommand, -SchtasksCommand,
# -ProcessListCommand (prints objects with Id, ParentId, CommandLine, Created) and -ProcessStopCommand (takes a process id,
# throws when it can't stop it) are test seams.
#Requires -Version 7.6
[CmdletBinding()]
param(
  [string]$Ref,
  [string[]]$Target,
  [string]$RepositoryRoot = (Split-Path -Parent $PSScriptRoot),
  [switch]$Force,
  [switch]$SkipCli,
  [switch]$ListTargets,
  [string]$NpmCommand = 'npm',
  [string]$BraidCommand = 'braid',
  [string]$SchtasksCommand = $(if ($env:SystemRoot) { Join-Path $env:SystemRoot 'System32/schtasks.exe' } else { 'schtasks' }),
  [int]$WaitSeconds = 120,
  [int]$RetrySeconds = 15,
  [string]$ProcessListCommand,
  [string]$ProcessStopCommand
)

$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $false
Set-StrictMode -Version Latest

$StampName = '.braid-install.json'

# For the recovery line: how far the CLI update got ('old': the installed braid is
# untouched, 'installing', 'new'), and the board task: '' (nothing to say: not
# asked to stop, no task, or not Windows), 'running' (never stopped), 'disabled',
# 'restarted' (started again because the install stopped with nothing changed),
# 'kept disabled' (the same, but it was disabled before this run), 'unstarted' (a
# start failed).
$script:Stage = 'old'
$script:Board = ''
# Typed by hand, these start the task whichever braid is installed.
$StartByHand = 'schtasks /change /tn "braid board" /enable, then schtasks /run /tn "braid board"'

function Fail {
  param([Parameter(Mandatory = $true)][string]$Message)
  [Console]::Error.WriteLine("install-skills: $Message")
  if ($script:Board) {
    $cli = switch ($script:Stage) {
      'old' { 'the installed braid is untouched' }
      'installing' { 'the installed braid may be half-installed (start the board only once braid --version works)' }
      'new' { 'the new braid CLI is installed' }
    }
    $task = switch ($script:Board) {
      'running' { 'the board task was not stopped: if you have one, the board is still running. Fix the cause and run this script again' }
      'disabled' { "the board task is disabled and will not start by itself. Fix the cause and run this script again, or start it with: $StartByHand" }
      'restarted' { 'the board task was started again' }
      'kept disabled' { "the board task was disabled before this run and stays disabled; to start it: $StartByHand" }
      'unstarted' { "see braid board service status; if the task is disabled or not running, start it with: $StartByHand" }
    }
    [Console]::Error.WriteLine("install-skills: $cli; $task")
  }
  exit 1
}

# `board service <action> --if-installed`: the exit code and the lines printed. A
# braid that cannot run at all counts as a failure, not as an exception.
function Invoke-BoardService {
  param(
    [Parameter(Mandatory = $true)][string]$Action,
    [Parameter(Mandatory = $true)][string]$Command,
    [string[]]$Before = @()
  )
  try {
    $lines = @(@(& $Command @Before board service $Action --if-installed 2>&1) | ForEach-Object { "$_" })
    return [pscustomobject]@{ Code = $LASTEXITCODE; Lines = $lines }
  } catch {
    return [pscustomobject]@{ Code = 1; Lines = @("$_") }
  }
}

# What a stop that reached the task prints, whether it then succeeded or not.
function Test-Disabled {
  param([Parameter(Mandatory = $true)]$Result)
  return ($Result.Lines -join ' ') -match 'braid board service: (stopped the board|the task is disabled)'
}

# Printed right after a stop, so an interrupted run has said it too.
function Write-Stopped {
  param([string[]]$Lines)
  if ($Lines) { Write-Output ($Lines -join "`n") }
  if ($script:Board -eq 'disabled') {
    Write-Output "the board task is disabled until this script starts it again; if the script is interrupted, start it with: $StartByHand"
  }
}

# Whether the board task exists (not off Windows, where there is no schtasks).
function Test-BoardTask {
  try {
    & $SchtasksCommand /query /tn 'braid board' *> $null
    return $LASTEXITCODE -eq 0
  } catch {
    return $false
  }
}

# Whether the board task exists and is disabled, from its definition (the status column is localised).
function Test-BoardTaskDisabled {
  try {
    $xml = @(& $SchtasksCommand /query /tn 'braid board' /xml 2>$null) -join "`n"
    return $LASTEXITCODE -eq 0 -and $xml -match '(?s)<Settings>(?:(?!</Settings>).)*?<Enabled>\s*false\s*</Enabled>'
  } catch {
    return $false
  }
}

# One line per tool the install lacks, with what to install.
function Get-MissingTool {
  $range = [string](Get-Content -LiteralPath (Join-Path $PSScriptRoot '../package.json') -Raw | ConvertFrom-Json).engines.node
  # Alternatives separated by `||`, each one major line (`>=24.22.0 <25`), as src/node-check.ts reads them.
  $lines = @($range -split '\|\|' | ForEach-Object { [regex]::Match($_.Trim(), '^>=((\d+)\.\d+\.\d+) <(\d+)$') })
  $readable = @($lines | Where-Object { -not $_.Success }).Count -eq 0
  $needs = $range
  $majors = '26'
  if ($readable) {
    $needs = @($lines | ForEach-Object { "$($_.Groups[2].Value) ($($_.Groups[1].Value) or newer)" }) -join ' or '
    $majors = @($lines | ForEach-Object { $_.Groups[2].Value }) -join ' or '
  }
  $getNode = "install Node.js $majors from https://nodejs.org/en/download"
  if (-not (Get-Command node -ErrorAction SilentlyContinue)) {
    "node is not on PATH; braid needs Node.js ${needs}: $getNode"
  } else {
    $found = "$(& node --version)".Trim()
    $version = $found -replace '^v' -replace '-.*$'
    $inRange = $version -match '^\d+\.\d+\.\d+$' -and @($lines | Where-Object {
        $_.Success -and [version]$version -ge [version]$_.Groups[1].Value -and [version]$version -lt [version]"$($_.Groups[3].Value).0.0"
      }).Count -gt 0
    if (-not $readable) {
      [Console]::Error.WriteLine("install-skills: cannot read the Node.js range '$range' in package.json, so the Node.js version is not checked")
    }
    if ($readable -and -not $inRange) {
      "node is '$found'; braid needs Node.js ${needs}: $getNode"
    }
  }
  if (-not $SkipCli -and -not (Get-Command $NpmCommand -ErrorAction SilentlyContinue)) {
    "npm is not on PATH; it comes with Node.js: $getNode"
  }
  if (-not (Get-Command git -ErrorAction SilentlyContinue)) {
    'git is not on PATH: install Git from https://git-scm.com/downloads'
  }
}

# A creation time as UTC ticks; $null when it isn't known.
function ConvertTo-CreationTick {
  param($Value)
  if ($Value -is [datetime]) { return $Value.ToUniversalTime().Ticks }
  return $null
}

# Every process (with -Id, that one) as Id, ParentId, CommandLine and Created; none when the list can't be read
# (the install then just runs, and nothing is stopped).
function Get-ProcessTable {
  param([Nullable[int]]$Id)
  try {
    if ($ProcessListCommand) {
      return @(& $ProcessListCommand | Where-Object { $null -eq $Id -or $_.Id -eq $Id } | ForEach-Object {
          [pscustomobject]@{ Id = [int]$_.Id; ParentId = [int]$_.ParentId; CommandLine = [string]$_.CommandLine; Created = ConvertTo-CreationTick $(if ($_.PSObject.Properties['Created']) { $_.Created }) }
        })
    }
    if ($IsWindows) {
      $query = @{ ClassName = 'Win32_Process'; Property = 'ProcessId', 'ParentProcessId', 'CommandLine', 'CreationDate' }
      if ($null -ne $Id) { $query.Filter = "ProcessId = $Id" }
      return @(Get-CimInstance @query | ForEach-Object {
          [pscustomobject]@{ Id = [int]$_.ProcessId; ParentId = [int]$_.ParentProcessId; CommandLine = [string]$_.CommandLine; Created = ConvertTo-CreationTick $_.CreationDate }
        })
    }
    $found = if ($null -ne $Id) { Get-Process -Id $Id -ErrorAction SilentlyContinue } else { Get-Process }
    return @($found | ForEach-Object {
        # Another user's start time may be refused.
        $started = try { $_.StartTime } catch { $null }
        [pscustomobject]@{ Id = $_.Id; ParentId = $(if ($_.Parent) { $_.Parent.Id } else { 0 }); CommandLine = [string]$_.CommandLine; Created = ConvertTo-CreationTick $started }
      })
  } catch {
    Write-Output "install-skills: the running processes can't be listed: $_" | Out-Host
    return @()
  }
}

# Where the installed package's cli.js can be, beside the `braid` on PATH: npm's
# global folder on Windows and elsewhere, and Volta's package image.
function Get-InstalledCli {
  $found = Get-Command $BraidCommand -CommandType Application, ExternalScript -ErrorAction SilentlyContinue | Select-Object -First 1
  if (-not $found) { return @() }
  $bin = Split-Path -Parent $found.Source
  $up = Split-Path -Parent $bin
  $tail = 'node_modules/@exones/braid/dist/cli.js'
  $image = Join-Path $up 'tools/image/packages/@exones/braid'
  return @((Join-Path $bin $tail), (Join-Path $up "lib/$tail"), (Join-Path $image $tail), (Join-Path $image "lib/$tail")) |
    ForEach-Object { [System.IO.Path]::GetFullPath($_) -replace '[\\/]+', '/' }
}

# The processes that run the installed cli.js, each with whether it serves the board:
# `board` followed only by the options of a serving run (src/commands/board.ts), so
# `board --url`, `--help`, `service` and anything unknown count as other commands.
# Runs of separators count as one (npm's braid.cmd makes `npm\\node_modules`). The path
# counts only as node's script, with nothing before it but the node or cmd launcher:
# a command line that only mentions it is another process.
function Get-BraidProcess {
  param([string[]]$Cli, [object[]]$Table)
  $cmd = '(?:(?:"(?:[^"]*/)?cmd(?:\.exe)?"|(?:[^\s"]*/)?cmd(?:\.exe)?)(?:\s+/[a-z])+\s+"*)?'
  $node = '(?:"(?:[^"]*/)?node(?:\.exe)?"|(?:[^\s"]*/)?node(?:\.exe)?)'
  $launcher = "^\s*$cmd$node(?:\s+--[^\s`"]+)*\s+`"?`$"
  $value = '(?:"[^"]*"|(?!--)[^\s"'']+)'
  $option = "(?:--(?:no-open|no-pause|service|demo|demo-t3-down|demo-not-ready)|--(?:host|project)\s+$value|--port\s+`"?\d+`"?)"
  $serving = "^[`"']?\s+board(?:\s+$option(?![^\s`"']))*\s*[`"']?\s*`$"
  foreach ($process in $Table) {
    if ($process.Id -eq $PID) { continue }
    $line = ([string]$process.CommandLine) -replace '[\\/]+', '/'
    foreach ($path in $Cli) {
      $at = $line.IndexOf($path, [System.StringComparison]::OrdinalIgnoreCase)
      if ($at -lt 0 -or $line.Substring(0, $at) -notmatch $launcher) { continue }
      $rest = $line.Substring($at + $path.Length)
      [pscustomobject]@{ Id = $process.Id; CommandLine = [string]$process.CommandLine; Arguments = ($rest -replace '^["'']?\s*' -replace '\s*["'']?\s*$'); Created = $process.Created; Board = ($rest -cmatch $serving) }
      break
    }
  }
}

function Format-Process {
  param([object[]]$Processes)
  return (@($Processes | ForEach-Object {
        $line = $_.CommandLine
        if ($line.Length -gt 160) { $line = $line.Substring(0, 160) + '...' }
        "process $($_.Id): $line"
      }) -join '; ')
}

# Stops the installed package's board processes and whatever they started (a trace collect), and says what
# happened. Windows reuses ids, so a parent id alone proves nothing: a child is one created no earlier than its
# parent, and each process is read again right before its stop.
function Stop-LeftBoard {
  param([string[]]$Cli)
  $table = @(Get-ProcessTable)
  $tree = [System.Collections.Generic.List[object]]::new()
  $ids = [System.Collections.Generic.HashSet[int]]::new()
  $unread = [System.Collections.Generic.List[object]]::new()
  foreach ($board in @(Get-BraidProcess -Cli $Cli -Table $table | Where-Object Board)) {
    if ($null -eq $board.Created) { $unread.Add($board) } elseif ($ids.Add($board.Id)) { $tree.Add($board) }
  }
  for ($i = 0; $i -lt $tree.Count; $i++) {
    $parent = $tree[$i]
    foreach ($child in @($table | Where-Object { $_.ParentId -eq $parent.Id -and $_.Id -ne $PID })) {
      if ($null -eq $child.Created) { $unread.Add($child) } elseif ($child.Created -ge $parent.Created -and $ids.Add($child.Id)) { $tree.Add($child) }
    }
  }
  $stopped = [System.Collections.Generic.List[int]]::new()
  $kept = [System.Collections.Generic.List[string]]::new()
  foreach ($process in @($unread | Where-Object { -not $ids.Contains($_.Id) } | Sort-Object Id -Unique)) {
    $kept.Add("its creation time can't be read: $(Format-Process $process)")
  }
  foreach ($process in $tree) {
    $now = @(Get-ProcessTable -Id $process.Id)
    if ($now.Count -eq 0) { $kept.Add("gone, or couldn't be read again: process $($process.Id)"); continue }
    if ($now[0].Created -ne $process.Created) { $kept.Add("no longer the same process: process $($process.Id)"); continue }
    try {
      if ($ProcessStopCommand) { & $ProcessStopCommand $process.Id } else { Stop-Process -Id $process.Id -Force -ErrorAction Stop }
      $stopped.Add($process.Id)
    } catch {
      $kept.Add("the stop failed: process $($process.Id): $($_.Exception.Message)")
    }
  }
  if ($stopped.Count -gt 0) { Write-Output "stopped the board processes left running: $($stopped -join ', ')" }
  foreach ($line in $kept) { Write-Output "not stopped, $line" }
}

# Waits, up to -WaitSeconds, for the other braid commands that run the installed cli.js. One still running then ends
# the script: nothing is installed yet, so the board task that was stopped is started again, by the braid that stopped it
# (-Start and -StartBefore), unless it was disabled before.
function Wait-BraidCommand {
  param([string[]]$Cli, [string]$Start, [string[]]$StartBefore = @(), [switch]$WasDisabled)
  $deadline = [DateTime]::UtcNow.AddSeconds($WaitSeconds)
  $said = $false
  while ($true) {
    $running = @(Get-BraidProcess -Cli $Cli -Table @(Get-ProcessTable) | Where-Object { -not $_.Board })
    if ($running.Count -eq 0) { return }
    if ([DateTime]::UtcNow -ge $deadline) {
      if ($script:Board -eq 'disabled') {
        if ($WasDisabled) {
          $script:Board = 'kept disabled'
        } else {
          $started = Invoke-BoardService -Action start -Command $Start -Before $StartBefore
          if ($started.Lines) { Write-Output ($started.Lines -join "`n") }
          $script:Board = if ($started.Code -eq 0) { 'restarted' } else { 'unstarted' }
        }
      }
      # The arguments, not the whole command line: the paths before them could push the command out of sight.
      $names = @($running | ForEach-Object {
          $command = "braid $($_.Arguments)".TrimEnd()
          if ($command.Length -gt 160) { $command = $command.Substring(0, 160) + '...' }
          "$command (process $($_.Id))"
        }) -join '; '
      Fail "braid commands still run after ${WaitSeconds}s: $names. Nothing was installed and the old braid is unchanged. Run this script again once they have ended, or with a longer -WaitSeconds"
    }
    if (-not $said) { Write-Output "waiting up to ${WaitSeconds}s for running braid commands: $(Format-Process $running)"; $said = $true }
    Start-Sleep -Seconds 1
  }
}

function Invoke-Git {
  param([Parameter(Mandatory = $true)][string[]]$GitArguments)
  $output = & git -C $RepositoryRoot @GitArguments 2>&1
  if ($LASTEXITCODE -ne 0) {
    Fail "git $($GitArguments -join ' ') exited ${LASTEXITCODE}: $output"
  }
  return $output
}

$Target = @($Target | ForEach-Object { ([string]$_).Split([System.IO.Path]::PathSeparator) } | Where-Object { $_ })
if ($Target.Count -eq 0) {
  $userHome = if ($env:USERPROFILE) { $env:USERPROFILE } elseif ($env:HOME) { $env:HOME } else { [Environment]::GetFolderPath('UserProfile') }
  $Target = @(
    (Join-Path $userHome '.cursor/skills'),
    (Join-Path $userHome '.codex/skills'),
    (Join-Path $userHome '.claude/skills'),
    (Join-Path $userHome '.gemini/config/skills'),
    (Join-Path $userHome '.gemini/antigravity/skills'),
    (Join-Path $userHome '.gemini/skills'),
    (Join-Path $userHome '.braid/skills')
  )
}

if ($ListTargets) {
  $Target | ForEach-Object { Write-Output ([System.IO.Path]::GetFullPath($_)) }
  exit 0
}

$missing = @(Get-MissingTool)
if ($missing.Count -gt 0) {
  $missing | ForEach-Object { [Console]::Error.WriteLine("install-skills: $_") }
  exit 1
}

if (-not $Ref) {
  Invoke-Git @('fetch', '--quiet', 'origin', 'main') | Out-Null
  $Ref = 'origin/main'
} elseif ($Ref -match '^origin/(?<branch>.+)$') {
  Invoke-Git @('fetch', '--quiet', 'origin', $Matches['branch']) | Out-Null
}

$commit = ([string](Invoke-Git @('rev-parse', '--verify', '--end-of-options', "$Ref^{commit}"))).Trim()
$skills = @(Invoke-Git @('ls-tree', '-d', '--name-only', $commit, '.agents/skills/') |
    ForEach-Object { ([string]$_).Trim() } |
    Where-Object { $_ -cmatch '^\.agents/skills/braid(-[a-z0-9-]+)?$' } |
    ForEach-Object { $_.Substring('.agents/skills/'.Length) })
if ($skills.Count -eq 0) {
  Fail "no .agents/skills/braid or braid-* folders at $Ref ($commit)"
}

$work = Join-Path ([System.IO.Path]::GetTempPath()) ('braid-install-' + [guid]::NewGuid().ToString('n'))
New-Item -ItemType Directory -Path $work | Out-Null
try {
  $zip = Join-Path $work 'skills.zip'
  Invoke-Git @('archive', '--format=zip', '-o', $zip, $commit, '.agents/skills/') | Out-Null
  $zipFull = Join-Path $work 'ref.zip'
  if (-not $SkipCli) { Invoke-Git @('archive', '--format=zip', '-o', $zipFull, $commit) | Out-Null }
  $export = Join-Path $work 'export'
  Expand-Archive -LiteralPath $zip -DestinationPath $export
  $roots = @($Target | ForEach-Object { [System.IO.Path]::GetFullPath($_) })
  foreach ($rootFull in $roots) {
    foreach ($name in $skills) {
      $destination = Join-Path $rootFull $name
      if ((Test-Path -LiteralPath $destination) -and -not $Force -and -not (Test-Path -LiteralPath (Join-Path $destination $StampName) -PathType Leaf)) {
        Fail "$destination exists and was not installed by this script; use -Force to replace it"
      }
    }
  }

  $cliVersion = $null
  if (-not $SkipCli) {
    $source = Join-Path $work 'source'
    Expand-Archive -LiteralPath $zipFull -DestinationPath $source
    $packageJson = Join-Path $source 'package.json'
    if (-not (Test-Path -LiteralPath $packageJson -PathType Leaf)) {
      Fail "no package.json at $Ref ($commit); the braid CLI cannot be built (-SkipCli skips it)"
    }
    # That braid copies the skills. Read from its source, before the board is stopped; the suite's comparison
    # installs this checkout's HEAD, so it fails when the option moves to another file.
    $copier = Join-Path $source 'src/commands/skills.ts'
    if (-not (Test-Path -LiteralPath $copier -PathType Leaf) -or -not (Select-String -LiteralPath $copier -SimpleMatch '"--from"' -Quiet)) {
      Fail "$Ref ($($commit.Substring(0, 7))) is too old for this script (its braid has no 'skills install --from'); nothing was changed. Check that commit out and run its own scripts/Install-Skills.ps1 -Ref $commit"
    }
    $cliVersion = [string](Get-Content -LiteralPath $packageJson -Raw | ConvertFrom-Json).version
    $boardWasDisabled = Test-BoardTaskDisabled
    $stop = Invoke-BoardService -Action stop -Command $BraidCommand
    $boardCli = @{ Start = $BraidCommand }
    if (Test-Disabled $stop) { $script:Board = 'disabled' } elseif ($stop.Code -ne 0 -and (Test-BoardTask)) { $script:Board = 'running' }
    if ($stop.Code -ne 0 -and $script:Board) { Write-Output "the installed braid could not stop the board task: $($stop.Lines -join ' ')" }
    Write-Stopped $(if ($stop.Code -eq 0) { $stop.Lines })
    $tarballs = Join-Path $work 'tarball'
    New-Item -ItemType Directory -Path $tarballs | Out-Null
    Push-Location -LiteralPath $source
    try {
      foreach ($npmArguments in @(@('ci'), @('run', 'build'), @('pack', '--pack-destination', $tarballs))) {
        $output = & $NpmCommand @npmArguments 2>&1
        if ($LASTEXITCODE -ne 0) { Fail "npm $($npmArguments -join ' ') exited ${LASTEXITCODE}: $output" }
      }
    } finally {
      Pop-Location
    }
    $tarball = @(Get-ChildItem -LiteralPath $tarballs -Filter '*.tgz')
    if ($tarball.Count -ne 1) { Fail "npm pack made $($tarball.Count) tarballs, expected 1" }
    if ($stop.Code -ne 0) {
      $stop = Invoke-BoardService -Action stop -Command 'node' -Before (Join-Path $source 'dist/cli.js')
      if (Test-Disabled $stop) { $script:Board = 'disabled' } elseif ($stop.Code -eq 0 -and $script:Board -eq 'running') { $script:Board = '' }
      if ($stop.Code -ne 0) { Fail "board service stop failed, nothing was installed: $($stop.Lines -join ' ')" }
      $boardCli = @{ Start = 'node'; StartBefore = (Join-Path $source 'dist/cli.js') }
      Write-Stopped $stop.Lines
    }
    $installed = @(Get-InstalledCli)
    Stop-LeftBoard -Cli $installed
    Wait-BraidCommand -Cli $installed @boardCli -WasDisabled:$boardWasDisabled
    $script:Stage = 'installing'
    for ($attempt = 1; ; $attempt++) {
      $output = & $NpmCommand install -g $tarball[0].FullName 2>&1
      $code = $LASTEXITCODE
      if ($code -eq 0) { break }
      if ($attempt -ge 3) {
        $inWay = @(Get-BraidProcess -Cli $installed -Table @(Get-ProcessTable))
        $who = if ($inWay.Count) { "; processes in the way: $(Format-Process $inWay)" } else { '' }
        Fail "npm install -g exited ${code}: $output$who"
      }
      Write-Output "npm install -g exited $code; trying again in ${RetrySeconds}s"
      Start-Sleep -Seconds $RetrySeconds
      Stop-LeftBoard -Cli $installed
    }
    # Volta's launcher runs `volta run`, which turns every non-zero exit into 126, and a launcher that runs plain
    # `node` gets the version the current project pins, which braid may refuse. So a Volta launcher (Volta's shim, or
    # this script's from an earlier install) always becomes one that runs the Node.js selected here, by its full path.
    $replaced = $false
    $found = Get-Command $BraidCommand -CommandType Application, ExternalScript -ErrorAction SilentlyContinue | Select-Object -First 1
    $binDir = if ($found) { Split-Path -Parent $found.Source } else { $null }
    $shim = if ($binDir) { Join-Path $binDir 'braid' } else { $null }
    $cliJs = if ($binDir) {
      @('', 'lib/') | ForEach-Object { Join-Path (Split-Path -Parent $binDir) "tools/image/packages/@exones/braid/$($_)node_modules/@exones/braid/dist/cli.js" } |
        Where-Object { Test-Path -LiteralPath $_ -PathType Leaf } | Select-Object -First 1
    }
    if ($cliJs -and (Test-Path -LiteralPath $shim -PathType Leaf)) {
      # Off Windows Volta's launcher is a link to its own program, which has no text to match.
      $voltaLink = [string](Get-Item -LiteralPath $shim -Force).LinkTarget -match 'volta-shim'
      if ($voltaLink -or (Get-Content -LiteralPath $shim -Raw) -match 'volta run|tools/image/packages/@exones/braid/') {
        $nodePath = [System.IO.Path]::GetFullPath("$(& node -p 'process.execPath')".Trim())
        $cliPath = [System.IO.Path]::GetFullPath($cliJs)
        $utf8 = [System.Text.UTF8Encoding]::new($false)
        $withCmd = Test-Path -LiteralPath "$shim.cmd"
        # Nothing is written through a link: the link is removed first, whatever it points to.
        foreach ($path in $shim, "$shim.cmd") {
          if ((Test-Path -LiteralPath $path) -and (Get-Item -LiteralPath $path -Force).LinkTarget) { Remove-Item -LiteralPath $path }
        }
        [System.IO.File]::WriteAllText($shim, "#!/bin/sh`nexec `"$($nodePath.Replace('\', '/'))`" `"$($cliPath.Replace('\', '/'))`" `"`$@`"`n", $utf8)
        if (-not $IsWindows) { & chmod +x $shim }
        if ($withCmd) {
          [System.IO.File]::WriteAllText("$shim.cmd", "@echo off`r`n`"$nodePath`" `"$cliPath`" %*`r`n", $utf8)
        }
        $replaced = $true
        Write-Output "replaced the Volta launcher $shim with one that runs $nodePath, whatever Node.js a project pins"
      }
    }
    $printed = (@(& $BraidCommand --version 2>&1) | ForEach-Object { "$_" }) -join "`n"
    if ($LASTEXITCODE -ne 0 -or $printed.Trim() -ne "braid $cliVersion") {
      Fail "braid --version printed '$($printed.Trim())' after install, expected 'braid $cliVersion'"
    }
    # Proof of the new launcher: it answers with a `node` that braid can't run on first on PATH.
    if ($replaced) {
      $standIn = Join-Path $work 'old-node'
      New-Item -ItemType Directory -Path $standIn | Out-Null
      if ($IsWindows) {
        [System.IO.File]::WriteAllText((Join-Path $standIn 'node.cmd'), "@exit /b 1`r`n")
      } else {
        [System.IO.File]::WriteAllText((Join-Path $standIn 'node'), "#!/bin/sh`nexit 1`n")
        & chmod +x (Join-Path $standIn 'node')
      }
      $oldPath = $env:PATH
      Push-Location -LiteralPath $work
      try {
        $env:PATH = "$standIn$([System.IO.Path]::PathSeparator)$oldPath"
        $printed = (@(& $BraidCommand --version 2>&1) | ForEach-Object { "$_" }) -join "`n"
        $code = $LASTEXITCODE
      } finally {
        $env:PATH = $oldPath
        Pop-Location
      }
      if ($code -ne 0 -or $printed.Trim() -ne "braid $cliVersion") {
        Fail "with an unsupported node first on PATH, braid --version exited $code and printed '$($printed.Trim())', expected 'braid $cliVersion'"
      }
    }
    # braid wait and braid limits answer through exit codes: check one known code (braid wait 9999 exits 2, no such braid).
    function Get-NoSuchBraidCode {
      Push-Location -LiteralPath $work
      try { & $BraidCommand wait 9999 *> $null; return $LASTEXITCODE } finally { Pop-Location }
    }
    $code = Get-NoSuchBraidCode
    if ($code -ne 2) {
      Fail "braid wait 9999 exited $code after install, expected 2: the installed braid loses its exit codes (a Volta shim returns 126); put a launcher that runs Node.js by its full path on the installed dist/cli.js first on PATH"
    }
    $script:Stage = 'new'
    Write-Output "installed braid CLI $cliVersion from $($commit.Substring(0, 7)) ($Ref)"
  }

  $stamp = [ordered]@{
    ref = $Ref
    commit = $commit
    installedAt = [DateTime]::UtcNow.ToString('o')
    source = [System.IO.Path]::GetFullPath($RepositoryRoot)
  }
  if ($null -ne $cliVersion) { $stamp['cliVersion'] = $cliVersion }
  $stampJson = $stamp | ConvertTo-Json
  foreach ($name in $skills) {
    [System.IO.File]::WriteAllText((Join-Path $export ".agents/skills/$name/$StampName"), "$stampJson`n", [System.Text.UTF8Encoding]::new($false))
  }

  $arguments = @('skills', 'install', '--from', (Join-Path $export '.agents/skills')) + @($roots | ForEach-Object { '--target'; $_ })
  if ($Force) { $arguments += '--force' }
  try {
    $output = @(@(& $BraidCommand @arguments 2>&1) | ForEach-Object { "$_" })
    $code = $LASTEXITCODE
  } catch {
    $output = @("$_")
    $code = 1
  }
  if ($code -ne 0) {
    $hint = if ($SkipCli) { '; with -SkipCli the installed braid copies the skills, and it is missing, too old (no --from) or failed: run without -SkipCli' } else { '' }
    Fail "braid skills install exited ${code}: $($output -join ' ')$hint"
  }
  Write-Output "skills from $($commit.Substring(0, 7)) (${Ref}):"
  Write-Output ($output -join "`n")

  if ($null -ne $cliVersion) {
    $start = Invoke-BoardService -Action start -Command $BraidCommand
    if ($start.Code -ne 0) {
      $script:Board = 'unstarted'
      Fail "the CLI and the skills are installed, but the board task did not start: $($start.Lines -join ' ')"
    }
    if ($start.Lines.Count -gt 0) { Write-Output ($start.Lines -join "`n") }
  }
} catch {
  Fail "$_"
} finally {
  Remove-Item -LiteralPath $work -Recurse -Force -ErrorAction SilentlyContinue
}
exit 0
