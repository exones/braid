#Requires -Version 7.6
# scripts/Install-Skills.ps1 against a disposable repository and disposable
# target folders under $TestDrive. The installer is run as a separate pwsh
# process because it ends with exit. The braid it calls to copy the skills is this
# checkout's built one, so `npm run build` comes first (npm run verify:full does it).

BeforeAll {
  $script:Installer = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../../scripts/Install-Skills.ps1'))
  $script:RealRoot = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../..'))
  $script:BuiltCli = Join-Path $script:RealRoot 'dist/cli.js'
  if (-not (Test-Path -LiteralPath $script:BuiltCli -PathType Leaf)) { throw 'dist/cli.js is missing: run npm run build first' }

  function Invoke-RepoGit {
    param([Parameter(Mandatory = $true)][string[]]$GitArguments)
    & git -C $script:Repo @GitArguments | Out-Null
    if ($LASTEXITCODE -ne 0) {
      throw "git $($GitArguments -join ' ') exited $LASTEXITCODE"
    }
    if ($GitArguments[0] -eq 'commit') {
      & git -C $script:Repo push -q origin main | Out-Null
    }
  }

  function Write-RepoFile {
    param(
      [Parameter(Mandatory = $true)][string]$Relative,
      [Parameter(Mandatory = $true)][string]$Text
    )
    $path = Join-Path $script:Repo $Relative
    New-Item -ItemType Directory -Force -Path (Split-Path -Parent $path) | Out-Null
    [System.IO.File]::WriteAllText($path, $Text, [System.Text.UTF8Encoding]::new($false))
  }

  function Invoke-Install {
    param([string[]]$Extra = @(), [string]$Root = $script:Repo, [switch]$Cli)
    $targets = $script:TargetA + [System.IO.Path]::PathSeparator + $script:TargetB
    $arguments = @('-NoProfile', '-File', $script:Installer, '-RepositoryRoot', $Root, '-Target', $targets) + $Extra
    if (-not $Cli) { $arguments += '-SkipCli' }
    if ($Extra -notcontains '-BraidCommand') { $arguments += @('-BraidCommand', $script:BuiltBraid) }
    $lines = @(& pwsh @arguments 2>&1)
    return [pscustomobject]@{ Code = $LASTEXITCODE; Text = (($lines | ForEach-Object { "$_" }) -join "`n") }
  }

  function Get-Installed {
    param(
      [Parameter(Mandatory = $true)][string]$Root,
      [Parameter(Mandatory = $true)][string]$Relative
    )
    return [System.IO.File]::ReadAllText((Join-Path $Root $Relative))
  }
  # One run of the installer with a PATH that holds only these stand-ins, each printing its text; its exit code goes
  # to $script:Code.
  function Invoke-WithTools {
    param([Parameter(Mandatory = $true)][hashtable]$Tools, [string]$Installer = $script:Installer)
    $bin = Join-Path $TestDrive ([guid]::NewGuid().ToString('n'))
    New-Item -ItemType Directory -Path $bin | Out-Null
    foreach ($tool in $Tools.Keys) {
      if ($IsWindows) {
        Set-Content -LiteralPath (Join-Path $bin "$tool.cmd") -Value "@echo $($Tools[$tool])"
      } else {
        $file = Join-Path $bin $tool
        [System.IO.File]::WriteAllText($file, "#!/bin/sh`necho '$($Tools[$tool])'`n")
        & chmod +x $file
      }
    }
    $pwsh = [System.Environment]::ProcessPath
    $oldPath = $env:PATH
    try {
      $env:PATH = $bin
      & $pwsh -NoProfile -File $Installer -RepositoryRoot $script:Repo -Target $script:TargetA 2>&1 | ForEach-Object { "$_" }
      $script:Code = $LASTEXITCODE
    } finally {
      $env:PATH = $oldPath
    }
  }
}

Describe 'Install-Skills.ps1' {
  BeforeEach {
    $work = Join-Path $TestDrive ([guid]::NewGuid().ToString('n'))
    $script:Repo = Join-Path $work 'repo'
    $script:TargetA = Join-Path $work 'hosts/a'
    $script:TargetB = Join-Path $work 'hosts/b'
    $script:BuiltBraid = Join-Path $TestDrive 'built-braid.ps1'
    Set-Content -LiteralPath $script:BuiltBraid -Value "& node '$($script:BuiltCli)' @args; exit `$LASTEXITCODE"
    New-Item -ItemType Directory -Path $script:Repo | Out-Null
    Invoke-RepoGit @('init', '-q', '-b', 'main')
    Invoke-RepoGit @('config', 'user.email', 'fixture@example.invalid')
    Invoke-RepoGit @('config', 'user.name', 'fixture')
    Invoke-RepoGit @('config', 'core.autocrlf', 'false')
    Write-RepoFile '.agents/skills/braid-demo/SKILL.md' "v1`n"
    Write-RepoFile '.agents/skills/braid-demo/assets/t.md' "asset`n"
    Write-RepoFile '.agents/skills/braid/SKILL.md' "coordinator`n"
    foreach ($name in @('other', 'braidx', 'my-braid', 'Braid-Upper')) {
      Write-RepoFile ".agents/skills/$name/SKILL.md" "not braid`n"
    }
    & git init -q --bare -b main (Join-Path $work 'origin.git')
    Invoke-RepoGit @('remote', 'add', 'origin', (Join-Path $work 'origin.git'))
    Invoke-RepoGit @('add', '-A')
    Invoke-RepoGit @('commit', '-q', '-m', 'v1')
    $script:First = (& git -C $script:Repo rev-parse HEAD).Trim()
  }

  It 'installs the committed braid skills and a stamp into every target' {
    $result = Invoke-Install
    $result.Code | Should -Be 0 -Because $result.Text
    foreach ($root in @($script:TargetA, $script:TargetB)) {
      Get-Installed $root 'braid-demo/SKILL.md' | Should -Be "v1`n"
      Get-Installed $root 'braid-demo/assets/t.md' | Should -Be "asset`n"
      Get-Installed $root 'braid/SKILL.md' | Should -Be "coordinator`n"
      (Get-Installed $root 'braid/.braid-install.json' | ConvertFrom-Json).commit | Should -Be $script:First
      $stamp = Get-Installed $root 'braid-demo/.braid-install.json' | ConvertFrom-Json
      $stamp.commit | Should -Be $script:First
      $stamp.ref | Should -Be 'origin/main'
      @(Get-ChildItem -LiteralPath $root -Force | ForEach-Object Name | Sort-Object) | Should -Be @('braid', 'braid-demo')
    }
  }

  It 'replaces an earlier install with newly committed content and ignores uncommitted edits' {
    (Invoke-Install).Code | Should -Be 0
    Write-RepoFile '.agents/skills/braid-demo/SKILL.md' "v2`n"
    Invoke-RepoGit @('commit', '-q', '-am', 'v2')
    Write-RepoFile '.agents/skills/braid-demo/SKILL.md' "uncommitted`n"

    $result = Invoke-Install
    $result.Code | Should -Be 0 -Because $result.Text
    Get-Installed $script:TargetA 'braid-demo/SKILL.md' | Should -Be "v2`n"
  }

  It 'leaves unrelated folders alone and no staging folders behind' {
    New-Item -ItemType Directory -Force -Path (Join-Path $script:TargetA 'mine') | Out-Null
    (Invoke-Install).Code | Should -Be 0
    (Invoke-Install).Code | Should -Be 0
    @(Get-ChildItem -LiteralPath $script:TargetA -Force | ForEach-Object Name | Sort-Object) | Should -Be @('braid', 'braid-demo', 'mine')
  }

  It 'refuses to replace a folder it did not install unless -Force is given' {
    New-Item -ItemType Directory -Force -Path (Join-Path $script:TargetB 'braid-demo') | Out-Null
    [System.IO.File]::WriteAllText((Join-Path $script:TargetB 'braid-demo/SKILL.md'), "someone else's`n")

    $result = Invoke-Install
    $result.Code | Should -Not -Be 0
    $result.Text | Should -Match 'not installed by this script'
    Get-Installed $script:TargetB 'braid-demo/SKILL.md' | Should -Be "someone else's`n"

    $forced = Invoke-Install -Extra @('-Force')
    $forced.Code | Should -Be 0 -Because $forced.Text
    Get-Installed $script:TargetB 'braid-demo/SKILL.md' | Should -Be "v1`n"
  }

  It 'checks every target before it replaces anything' {
    (Invoke-Install).Code | Should -Be 0
    Write-RepoFile '.agents/skills/braid-demo/SKILL.md' "v2`n"
    Invoke-RepoGit @('commit', '-q', '-am', 'v2')
    Remove-Item -LiteralPath (Join-Path $script:TargetB 'braid-demo/.braid-install.json') -Force

    $result = Invoke-Install
    $result.Code | Should -Not -Be 0
    $result.Text | Should -Match 'not installed by this script'
    Get-Installed $script:TargetA 'braid-demo/SKILL.md' | Should -Be "v1`n"
  }

  It 'removes stamped braid skills that left the ref and keeps unstamped folders' {
    Write-RepoFile '.agents/skills/braid-old/SKILL.md' "old`n"
    Invoke-RepoGit @('add', '-A')
    Invoke-RepoGit @('commit', '-q', '-m', 'add braid-old')
    (Invoke-Install).Code | Should -Be 0
    Get-Installed $script:TargetA 'braid-old/SKILL.md' | Should -Be "old`n"
    foreach ($name in @('braid-mine', 'other')) {
      New-Item -ItemType Directory -Force -Path (Join-Path $script:TargetA $name) | Out-Null
    }
    Invoke-RepoGit @('rm', '-q', '-r', '.agents/skills/braid-old')
    Invoke-RepoGit @('commit', '-q', '-m', 'drop braid-old')

    $result = Invoke-Install
    $result.Code | Should -Be 0 -Because $result.Text
    @(Get-ChildItem -LiteralPath $script:TargetA -Force | ForEach-Object Name | Sort-Object) | Should -Be @('braid', 'braid-demo', 'braid-mine', 'other')
    @(Get-ChildItem -LiteralPath $script:TargetB -Force | ForEach-Object Name | Sort-Object) | Should -Be @('braid', 'braid-demo')
  }

  It 'installs this repository''s braid, braid-experimenter, braid-idea, braid-pm, braid-researcher, braid-reviewer and braid-worker and removes them once they leave the ref' {
    $real = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot '../..'))
    $result = Invoke-Install -Root $real -Extra @('-Ref', 'HEAD')
    $result.Code | Should -Be 0 -Because $result.Text
    foreach ($root in @($script:TargetA, $script:TargetB)) {
      @(Get-ChildItem -LiteralPath $root -Force | ForEach-Object Name | Sort-Object) | Should -Be @('braid', 'braid-experimenter', 'braid-idea', 'braid-pm', 'braid-researcher', 'braid-reviewer', 'braid-worker')
      Get-Installed $root 'braid-reviewer/SKILL.md' | Should -Match '(?m)^name: braid-reviewer$'
      Test-Path -LiteralPath (Join-Path $root 'braid-reviewer/.braid-install.json') -PathType Leaf | Should -BeTrue
      # One stop-cases.md, in braid; the other two skills link to it and the link resolves where they are installed.
      @(Get-ChildItem -LiteralPath $root -Recurse -File -Filter 'stop-cases.md').Count | Should -Be 1
      foreach ($skill in @('braid-reviewer', 'braid-worker')) {
        $link = '../braid/references/stop-cases.md'
        Get-Installed $root "$skill/SKILL.md" | Should -Match ([regex]::Escape("]($link)"))
        Test-Path -LiteralPath (Join-Path $root "$skill/$link") -PathType Leaf | Should -BeTrue
      }
      # braid-worker sends spikes to braid-researcher's method; the link resolves where they are installed.
      Get-Installed $root 'braid-researcher/SKILL.md' | Should -Match '(?m)^name: braid-researcher$'
      Get-Installed $root 'braid-worker/SKILL.md' | Should -Match ([regex]::Escape('](../braid-researcher/SKILL.md)'))
      Test-Path -LiteralPath (Join-Path $root 'braid-worker/../braid-researcher/SKILL.md') -PathType Leaf | Should -BeTrue
      # braid-worker points experiment items to braid-experimenter, whose citations resolve in its own references.
      Get-Installed $root 'braid-worker/SKILL.md' | Should -Match ([regex]::Escape('](../braid-experimenter/SKILL.md)'))
      Get-Installed $root 'braid-experimenter/SKILL.md' | Should -Match '(?m)^name: braid-experimenter$'
      Test-Path -LiteralPath (Join-Path $root 'braid-experimenter/references/sources.md') -PathType Leaf | Should -BeTrue
      # braid-idea links to braid's setup reference, which resolves where it is installed.
      Get-Installed $root 'braid-idea/SKILL.md' | Should -Match '(?m)^name: braid-idea$'
      Get-Installed $root 'braid-idea/SKILL.md' | Should -Match ([regex]::Escape('](../braid/references/setup.md)'))
      Test-Path -LiteralPath (Join-Path $root 'braid-idea/../braid/references/setup.md') -PathType Leaf | Should -BeTrue
      # braid-pm links to the braid skill it launches coordinators of; the link resolves where it is installed.
      Get-Installed $root 'braid-pm/SKILL.md' | Should -Match '(?m)^name: braid-pm$'
      Get-Installed $root 'braid-pm/SKILL.md' | Should -Match ([regex]::Escape('](../braid/SKILL.md)'))
      Test-Path -LiteralPath (Join-Path $root 'braid-pm/../braid/SKILL.md') -PathType Leaf | Should -BeTrue
    }

    $result = Invoke-Install
    $result.Code | Should -Be 0 -Because $result.Text
    foreach ($root in @($script:TargetA, $script:TargetB)) {
      @(Get-ChildItem -LiteralPath $root -Force | ForEach-Object Name | Sort-Object) | Should -Be @('braid', 'braid-demo')
    }
  }

  It 'without -Ref fetches and installs origin/main, not a stale local main' {
    # origin gets v2 from a second clone; the local main stays at v1
    $other = Join-Path $TestDrive ([guid]::NewGuid().ToString('n'))
    & git clone -q (Join-Path (Split-Path -Parent $script:Repo) 'origin.git') $other
    & git -C $other config user.email fixture@example.invalid
    & git -C $other config user.name fixture
    [System.IO.File]::WriteAllText((Join-Path $other '.agents/skills/braid-demo/SKILL.md'), "v2`n")
    & git -C $other commit -q -am v2
    & git -C $other push -q origin main
    $newest = (& git -C $other rev-parse HEAD).Trim()

    $result = Invoke-Install
    $result.Code | Should -Be 0 -Because $result.Text
    Get-Installed $script:TargetA 'braid-demo/SKILL.md' | Should -Be "v2`n"
    (Get-Installed $script:TargetA 'braid-demo/.braid-install.json' | ConvertFrom-Json).commit | Should -Be $newest
    (& git -C $script:Repo rev-parse main).Trim() | Should -Be $script:First
  }

  It 'lists the Antigravity and Gemini CLI folders among the default targets, under the home, without installing' {
    $fakeHome = Join-Path $TestDrive ([guid]::NewGuid().ToString('n'))
    New-Item -ItemType Directory -Force -Path $fakeHome | Out-Null
    $oldProfile = $env:USERPROFILE; $oldHome = $env:HOME
    try {
      $env:USERPROFILE = $fakeHome; $env:HOME = $fakeHome
      # -ListTargets only prints and exits. A script without it fails at parameter
      # binding, before any code runs, so this can never install into a real home.
      $lines = @(& pwsh -NoProfile -File $script:Installer -ListTargets 2>&1 | ForEach-Object { "$_" })
      $code = $LASTEXITCODE
    } finally {
      $env:USERPROFILE = $oldProfile; $env:HOME = $oldHome
    }
    $code | Should -Be 0 -Because ($lines -join "`n")
    $home_ = [System.IO.Path]::GetFullPath($fakeHome)
    foreach ($line in $lines) {
      $line.StartsWith($home_) | Should -BeTrue -Because "$line is outside the temp home"
    }
    $expected = @('.cursor/skills', '.codex/skills', '.claude/skills', '.braid/skills', '.gemini/config/skills', '.gemini/antigravity/skills', '.gemini/skills') |
      ForEach-Object { [System.IO.Path]::GetFullPath((Join-Path $fakeHome $_)) }
    @($lines | Sort-Object) | Should -Be @($expected | Sort-Object)
    foreach ($path in $expected) { Test-Path -LiteralPath $path | Should -BeFalse -Because "$path was created" }
  }

  It 'has the same default folders as braid skills install on a machine with every agent' {
    $fakeHome = Join-Path $TestDrive ([guid]::NewGuid().ToString('n'))
    foreach ($folder in @('.cursor', '.codex', '.claude', '.gemini/antigravity', '.gemini/tmp')) {
      New-Item -ItemType Directory -Force -Path (Join-Path $fakeHome $folder) | Out-Null
    }
    $oldProfile = $env:USERPROFILE; $oldHome = $env:HOME
    try {
      $env:USERPROFILE = $fakeHome; $env:HOME = $fakeHome
      $listed = @(& pwsh -NoProfile -File $script:Installer -ListTargets)
      $output = @(& node $script:BuiltCli skills install 2>&1 | ForEach-Object { "$_" })
      $code = $LASTEXITCODE
    } finally {
      $env:USERPROFILE = $oldProfile; $env:HOME = $oldHome
    }
    $code | Should -Be 0 -Because ($output -join "`n")
    $installed = @(Get-ChildItem -LiteralPath $fakeHome -Recurse -Force -Directory -Filter 'braid' |
        Where-Object { Test-Path -LiteralPath (Join-Path $_.FullName '.braid-install.json') } | ForEach-Object { $_.Parent.FullName })
    @($installed | Sort-Object) | Should -Be @($listed | Sort-Object)
  }

  It 'stops at once with one line when <Case>' -ForEach @(
    @{ Case = 'node is missing'; Tools = @{ npm = '11.0.0'; git = 'git' }; Says = 'node is not on PATH; braid needs Node\.js 24 \(24\.22\.0 or newer\) or 26 \(26\.13\.0 or newer\): install Node\.js 24 or 26 from https://nodejs\.org' }
    @{ Case = 'node is 22'; Tools = @{ node = 'v22.14.0'; npm = '11.0.0'; git = 'git' }; Says = "node is 'v22\.14\.0'; braid needs Node\.js 24 \(24\.22\.0 or newer\) or 26 \(26\.13\.0 or newer\): install Node\.js 24 or 26 from" }
    @{ Case = 'node is just under the floor'; Tools = @{ node = 'v24.21.0'; npm = '11.0.0'; git = 'git' }; Says = "node is 'v24\.21\.0'; braid needs Node\.js 24 \(24\.22\.0 or newer\) or 26 \(26\.13\.0 or newer\): install Node\.js 24 or 26 from" }
    @{ Case = 'node is 25'; Tools = @{ node = 'v25.0.0'; npm = '11.0.0'; git = 'git' }; Says = "node is 'v25\.0\.0'; braid needs Node\.js 24 \(24\.22\.0 or newer\) or 26 \(26\.13\.0 or newer\): install Node\.js 24 or 26 from" }
    @{ Case = 'node is an early 26'; Tools = @{ node = 'v26.12.9'; npm = '11.0.0'; git = 'git' }; Says = "node is 'v26\.12\.9'; braid needs Node\.js 24 \(24\.22\.0 or newer\) or 26 \(26\.13\.0 or newer\): install Node\.js 24 or 26 from" }
    @{ Case = 'node is too new'; Tools = @{ node = 'v27.0.0'; npm = '11.0.0'; git = 'git' }; Says = "node is 'v27\.0\.0'; braid needs Node\.js 24 \(24\.22\.0 or newer\) or 26 \(26\.13\.0 or newer\): install Node\.js 24 or 26 from" }
    @{ Case = 'npm is missing'; Tools = @{ node = 'v26.13.0'; git = 'git' }; Says = 'npm is not on PATH; it comes with Node\.js: install Node\.js 24 or 26 from' }
    @{ Case = 'git is missing'; Tools = @{ node = 'v26.13.0'; npm = '11.0.0' }; Says = 'git is not on PATH: install Git from https://git-scm\.com' }
  ) {
    $lines = @(Invoke-WithTools $Tools)
    $script:Code | Should -Be 1
    $lines.Count | Should -Be 1 -Because ($lines -join "`n")
    $lines[0] | Should -Match "^install-skills: $Says"
    Test-Path -LiteralPath $script:TargetA | Should -BeFalse
  }

  It 'says in one line that it cannot read the Node.js range, and goes on to the other checks' {
    # A copy of the script beside a package.json whose range it does not know.
    $copy = Join-Path $TestDrive ([guid]::NewGuid().ToString('n'))
    New-Item -ItemType Directory -Path (Join-Path $copy 'scripts') | Out-Null
    Copy-Item -LiteralPath $script:Installer -Destination (Join-Path $copy 'scripts')
    Set-Content -LiteralPath (Join-Path $copy 'package.json') -Value '{ "engines": { "node": "^24" } }'
    $lines = @(Invoke-WithTools @{ node = 'v22.14.0'; git = 'git' } -Installer (Join-Path $copy 'scripts/Install-Skills.ps1'))
    $lines.Count | Should -Be 2 -Because ($lines -join "`n")
    $lines[0] | Should -Match "^install-skills: cannot read the Node\.js range '\^24' in package\.json"
    $lines[1] | Should -Match '^install-skills: npm is not on PATH'
  }

  It 'takes Node.js <Version>' -ForEach @(
    @{ Version = 'v24.22.0' }
    @{ Version = 'v26.13.0' }
  ) {
    # No npm on this PATH, so the run stops after the checks and names only that.
    $lines = @(Invoke-WithTools @{ node = $Version; git = 'git' })
    $lines.Count | Should -Be 1 -Because ($lines -join "`n")
    $lines[0] | Should -Match '^install-skills: npm is not on PATH'
  }

  It 'with -Ref origin/main fetches first and installs the remote head, not a stale origin/main' {
    $other = Join-Path $TestDrive ([guid]::NewGuid().ToString('n'))
    & git clone -q (Join-Path (Split-Path -Parent $script:Repo) 'origin.git') $other
    & git -C $other config user.email fixture@example.invalid
    & git -C $other config user.name fixture
    [System.IO.File]::WriteAllText((Join-Path $other '.agents/skills/braid-demo/SKILL.md'), "v2`n")
    & git -C $other commit -q -am v2
    & git -C $other push -q origin main
    $newest = (& git -C $other rev-parse HEAD).Trim()
    (& git -C $script:Repo rev-parse origin/main).Trim() | Should -Be $script:First

    $result = Invoke-Install -Extra @('-Ref', 'origin/main')
    $result.Code | Should -Be 0 -Because $result.Text
    Get-Installed $script:TargetA 'braid-demo/SKILL.md' | Should -Be "v2`n"
    (Get-Installed $script:TargetA 'braid-demo/.braid-install.json' | ConvertFrom-Json).commit | Should -Be $newest
  }

  It 'fails before installing anything when the fetch for -Ref origin/<branch> fails' {
    $result = Invoke-Install -Extra @('-Ref', 'origin/no-such-branch')
    $result.Code | Should -Not -Be 0
    $result.Text | Should -Match 'fetch'
    Test-Path -LiteralPath (Join-Path $script:TargetA 'braid-demo') | Should -BeFalse

    Invoke-RepoGit @('remote', 'remove', 'origin')
    $result = Invoke-Install -Extra @('-Ref', 'origin/main')
    $result.Code | Should -Not -Be 0
    $result.Text | Should -Match 'fetch'
    Test-Path -LiteralPath (Join-Path $script:TargetA 'braid-demo') | Should -BeFalse
  }

  It 'installs a local branch or a commit ref without fetching' {
    Invoke-RepoGit @('remote', 'remove', 'origin')
    foreach ($ref in @('main', $script:First)) {
      $result = Invoke-Install -Extra @('-Ref', $ref)
      $result.Code | Should -Be 0 -Because $result.Text
      Get-Installed $script:TargetA 'braid-demo/SKILL.md' | Should -Be "v1`n"
    }
  }

  It 'fails without -Ref when origin cannot be fetched' {
    Invoke-RepoGit @('remote', 'remove', 'origin')
    $result = Invoke-Install
    $result.Code | Should -Not -Be 0
    $result.Text | Should -Match 'fetch'
  }

  It 'fails for a ref that does not exist' {
    (Invoke-Install -Extra @('-Ref', 'no-such-ref')).Code | Should -Not -Be 0
  }

  Context 'the braid CLI step, with npm and braid stubbed' {
    BeforeEach {
      $script:StubLog = Join-Path $TestDrive "stub-$([guid]::NewGuid().ToString('n')).log"
      $script:StubNpm = Join-Path $TestDrive 'npm-stub.ps1'
      $script:StubBraid = Join-Path $TestDrive 'braid-stub.ps1'
      # The stub npm logs its arguments and the working folder; pack writes a tarball.
      @'
Add-Content -LiteralPath $env:STUB_LOG -Value ("npm " + ($args -join ' ') + " @ " + (Split-Path -Leaf (Get-Location)))
if ($env:STUB_HELD_BY_INSTALL -and $args[0] -eq 'install') { Copy-Item -LiteralPath $env:STUB_HELD_BY_INSTALL -Destination $env:STUB_PROCESSES }
if ($env:STUB_FAIL -eq ($args -join ' ') -or ($env:STUB_FAIL -eq 'install -g' -and $args[0] -eq 'install') -or ($env:STUB_FAIL -eq 'pack' -and $args[0] -eq 'pack')) { Write-Output 'npm said why'; exit 3 }
# build makes the cli.js the installer falls back to when the installed braid cannot stop the board.
if ($args[0] -eq 'run') {
  New-Item -ItemType Directory -Force -Path dist | Out-Null
  Set-Content -LiteralPath dist/cli.js -Value 'require("node:fs").appendFileSync(process.env.STUB_LOG, "built " + process.argv.slice(2).join(" ") + "\n"); console.log(process.env.STUB_BUILT_PRINTS || ""); process.exit(Number(process.env.STUB_BUILT_CODE));'
}
if ($args[0] -eq 'pack') { Set-Content -LiteralPath (Join-Path $args[2] 'exones-braid-0.9.0.tgz') -Value 'tgz' }
exit 0
'@ | Set-Content -LiteralPath $script:StubNpm
      @'
Add-Content -LiteralPath $env:STUB_LOG -Value ("braid " + ($args -join ' '))
if ($args[0] -eq 'board') {
  if ($args[2] -eq 'stop') { if ($env:STUB_STOP_PRINTS) { Write-Output $env:STUB_STOP_PRINTS }; exit ([int]$env:STUB_STOP_CODE) }
  if ($args[2] -eq 'restart') { Write-Output 'braid board service: restarted the board on port 8765'; exit 0 }
  if ($env:STUB_START_PRINTS) { Write-Output $env:STUB_START_PRINTS }
  exit ([int]$env:STUB_START_CODE)
}
if ($args[0] -eq 'skills') { if ($env:STUB_SKILLS_FAIL) { Write-Output $env:STUB_SKILLS_FAIL; exit 4 }; & node $env:STUB_BUILT_CLI @args; exit $LASTEXITCODE }
if ($args[0] -eq 'wait') { if ($env:STUB_SHIM -and (Select-String -Quiet -Pattern 'volta run' -LiteralPath $env:STUB_SHIM)) { exit 126 }; exit ([int]$env:STUB_WAIT_CODE) }
# A launcher that runs whatever `node` comes first: it fails under the installer's stand-in, in a folder named old-node.
if ($env:STUB_NEEDS_NODE -and (Split-Path -Leaf (Split-Path -Parent @(Get-Command node -CommandType Application)[0].Source)) -eq 'old-node') { Write-Output 'braid needs another Node.js'; exit 1 }
Write-Output $env:STUB_BRAID_PRINTS
exit 0
'@ | Set-Content -LiteralPath $script:StubBraid
      $env:STUB_LOG = $script:StubLog
      $env:STUB_BRAID_PRINTS = 'braid 0.9.0'
      $env:STUB_FAIL = ''
      $env:STUB_BUILT_CLI = $script:BuiltCli
      $env:STUB_SKILLS_FAIL = ''
      $env:STUB_NO_TASK = ''
      $env:STUB_WAIT_CODE = '2'
      $env:STUB_SHIM = ''
      $env:STUB_NEEDS_NODE = ''
      $env:STUB_STOP_CODE = '0'
      $env:STUB_BUILT_CODE = '0'
      $env:STUB_STOP_PRINTS = ''
      $env:STUB_BUILT_PRINTS = ''
      $script:StubSchtasks = Join-Path $TestDrive 'schtasks-stub.ps1'
      Set-Content -LiteralPath $script:StubSchtasks -Value 'if ($args[0] -eq "/query") { if ($args -contains "/xml" -and $env:STUB_TASK_DISABLED) { "<Task><Triggers><Enabled>true</Enabled></Triggers><Settings><Enabled>false</Enabled></Settings></Task>" }; exit $(if ($env:STUB_NO_TASK) { 1 } else { 0 }) }; Add-Content -LiteralPath $env:STUB_LOG -Value ("schtasks " + ($args -join " ")); exit 0'
      # The process seams keep every test away from this machine's processes. The list comes from STUB_PROCESSES (JSON),
      # from the second listing on from STUB_LATER if set; a stopped id is logged and gone from the next listing. The stop
      # of an id in STUB_STOP_FAILS throws.
      $script:StubList = Join-Path $TestDrive 'ps-stub.ps1'
      $script:StubStop = Join-Path $TestDrive 'kill-stub.ps1'
      @'
if (-not $env:STUB_PROCESSES -or -not (Test-Path -LiteralPath $env:STUB_PROCESSES)) { return }
$list = $env:STUB_PROCESSES
if ($env:STUB_LATER) {
  if (Test-Path -LiteralPath "$env:STUB_LATER.listed") { $list = $env:STUB_LATER } else { Set-Content -LiteralPath "$env:STUB_LATER.listed" -Value '' }
}
$gone = @(if (Test-Path -LiteralPath $env:STUB_LOG) { Get-Content -LiteralPath $env:STUB_LOG | Where-Object { $_ -match '^stop (\d+)$' } | ForEach-Object { [int]($_ -replace '\D') } })
Get-Content -LiteralPath $list -Raw | ConvertFrom-Json | Where-Object { $gone -notcontains $_.Id }
'@ | Set-Content -LiteralPath $script:StubList
      Set-Content -LiteralPath $script:StubStop -Value 'if ("$($args[0])" -eq $env:STUB_STOP_FAILS) { throw "access is denied" }; Add-Content -LiteralPath $env:STUB_LOG -Value "stop $($args[0])"'
      $env:STUB_LATER = ''
      $env:STUB_STOP_FAILS = ''
      $env:STUB_PROCESSES = ''
      $script:Seams = @('-ProcessListCommand', $script:StubList, '-ProcessStopCommand', $script:StubStop, '-SchtasksCommand', $script:StubSchtasks, '-RetrySeconds', '0', '-WaitSeconds', '0')
      $script:Stubs = @('-NpmCommand', $script:StubNpm, '-BraidCommand', $script:StubBraid) + $script:Seams
      $env:STUB_TASK_DISABLED = ''
      $env:STUB_HELD_BY_INSTALL = ''
      $script:Stopped = 'braid board service: stopped the board on port 8765; braid board service start starts it again'
      $script:Unknown = 'error: usage: braid board service install [--port <n>] | remove | restart | status'
      $script:ByHand = 'schtasks /change /tn "braid board" /enable, then schtasks /run /tn "braid board"'
      $env:STUB_START_PRINTS = ''
      $env:STUB_START_CODE = '0'
      Write-RepoFile 'package.json' "{ `"name`": `"@exones/braid`", `"version`": `"0.9.0`" }`n"
      # What the script looks for in a ref: that its braid can copy the skills.
      Write-RepoFile 'src/commands/skills.ts' "arg === `"--from`"`n"
      Invoke-RepoGit @('add', '-A')
      Invoke-RepoGit @('commit', '-q', '-m', 'package')
    }
    AfterEach {
      foreach ($name in @('STUB_TASK_DISABLED', 'STUB_HELD_BY_INSTALL', 'STUB_BUILT_CLI', 'STUB_SKILLS_FAIL', 'STUB_NO_TASK', 'STUB_PROCESSES', 'STUB_LATER', 'STUB_STOP_FAILS', 'STUB_LOG', 'STUB_BRAID_PRINTS', 'STUB_FAIL', 'STUB_WAIT_CODE', 'STUB_SHIM', 'STUB_NEEDS_NODE', 'STUB_STOP_CODE', 'STUB_BUILT_CODE', 'STUB_STOP_PRINTS', 'STUB_BUILT_PRINTS', 'STUB_START_PRINTS', 'STUB_START_CODE')) { Remove-Item "Env:$name" -ErrorAction SilentlyContinue }
    }

    It 'builds, packs and globally installs the ref, checks the version and stamps it' {
      $result = Invoke-Install -Cli -Extra (@('-NpmCommand', $script:StubNpm, '-BraidCommand', $script:StubBraid) + $script:Seams)
      $result.Code | Should -Be 0 -Because $result.Text
      $log = @(Get-Content -LiteralPath $script:StubLog)
      $log.Count | Should -Be 9
      $log[0] | Should -Be 'braid board service stop --if-installed'
      $log[1] | Should -Match '^npm ci @ source$'
      $log[2] | Should -Match '^npm run build @ source$'
      $log[3] | Should -Match '^npm pack --pack-destination .+ @ source$'
      $log[4] | Should -Match '^npm install -g .+exones-braid-0\.9\.0\.tgz @ '
      $log[5] | Should -Be 'braid --version'
      $log[6] | Should -Be 'braid wait 9999'
      $log[7] | Should -Match '^braid skills install --from .+ --target .+ --target '
      $log[8] | Should -Be 'braid board service start --if-installed'
      (Get-Installed $script:TargetA 'braid/.braid-install.json' | ConvertFrom-Json).cliVersion | Should -Be '0.9.0'
    }

    It 'starts the board task after the install and prints its line; a failed start fails and says how to recover' {
      $env:STUB_START_PRINTS = 'braid board service: started the board on port 8765 (braid 0.9.0) at http://127.0.0.1:8765/'
      $result = Invoke-Install -Cli -Extra (@('-NpmCommand', $script:StubNpm, '-BraidCommand', $script:StubBraid) + $script:Seams)
      $result.Code | Should -Be 0 -Because $result.Text
      $result.Text | Should -Match 'started the board on port 8765 \(braid 0\.9\.0\) at http://127\.0\.0\.1:8765/'
      Get-Installed $script:TargetA 'braid-demo/SKILL.md' | Should -Not -BeNullOrEmpty
      $env:STUB_START_PRINTS = 'braid board service: port 8765 is held'
      $env:STUB_START_CODE = '1'
      $failed = Invoke-Install -Cli -Extra (@('-NpmCommand', $script:StubNpm, '-BraidCommand', $script:StubBraid) + $script:Seams)
      $failed.Code | Should -Not -Be 0
      $failed.Text | Should -Match 'the board task did not start: braid board service: port 8765 is held'
      $failed.Text | Should -Match "the new braid CLI is installed; see braid board service status.*$([regex]::Escape($script:ByHand))"
    }

    It 'never starts the board when <Step> fails, says the task is disabled and how to start it' -ForEach @(
      @{ Step = 'ci'; Says = 'npm ci exited 3: npm said why'; Recovery = 'the installed braid is untouched' }
      @{ Step = 'run build'; Says = 'npm run build exited 3'; Recovery = 'the installed braid is untouched' }
      @{ Step = 'pack'; Says = 'npm pack .+ exited 3'; Recovery = 'the installed braid is untouched' }
      @{ Step = 'install -g'; Says = 'npm install -g exited 3'; Recovery = 'may be half-installed' }
      @{ Step = 'version'; Says = 'expected .braid 0\.9\.0.'; Recovery = 'may be half-installed' }
      @{ Step = 'exit code'; Says = 'braid wait 9999 exited 126'; Recovery = 'may be half-installed' }
    ) {
      $env:STUB_STOP_PRINTS = $script:Stopped
      if ($Step -eq 'version') { $env:STUB_BRAID_PRINTS = 'braid 0.1.0' } elseif ($Step -eq 'exit code') { $env:STUB_WAIT_CODE = '126' } else { $env:STUB_FAIL = $Step }
      $result = Invoke-Install -Cli -Extra $script:Stubs
      $result.Code | Should -Not -Be 0
      $result.Text | Should -Match $Says
      $result.Text | Should -Match "$Recovery.*; the board task is disabled and will not start by itself.*$([regex]::Escape($script:ByHand))"
      $result.Text | Should -Match 'disabled until this script starts it again'
      $log = @(Get-Content -LiteralPath $script:StubLog)
      $log[0] | Should -Be 'braid board service stop --if-installed'
      @($log | Where-Object { $_ -match 'service (start|restart)|^schtasks' }).Count | Should -Be 0
      Test-Path -LiteralPath $script:TargetA | Should -BeFalse
    }

    It 'says the new CLI is installed and the board task is disabled when the skills step fails' {
      $env:STUB_STOP_PRINTS = $script:Stopped
      $env:STUB_SKILLS_FAIL = 'the skills step said why'
      $result = Invoke-Install -Cli -Extra $script:Stubs
      $result.Code | Should -Not -Be 0
      $result.Text | Should -Match 'braid skills install exited 4: the skills step said why'
      $result.Text | Should -Match "the new braid CLI is installed; the board task is disabled and will not start by itself.*$([regex]::Escape($script:ByHand))"
      $result.Text | Should -Not -Match 'SkipCli'
      @(Get-Content -LiteralPath $script:StubLog | Where-Object { $_ -match 'service (start|restart)|^schtasks' }).Count | Should -Be 0
      Test-Path -LiteralPath $script:TargetA | Should -BeFalse
    }

    It 'says to run without -SkipCli and changes nothing when the installed braid <Case>' -ForEach @(
      @{ Case = 'has no skills command'; Prints = 'error: unknown command: skills' }
      @{ Case = 'has skills install without --from'; Prints = 'error: usage: braid skills install [--target <folder>] [--force]' }
    ) {
      (Invoke-Install).Code | Should -Be 0
      Write-RepoFile '.agents/skills/braid-demo/SKILL.md' "v2`n"
      Invoke-RepoGit @('commit', '-q', '-am', 'v2')
      $env:STUB_SKILLS_FAIL = $Prints
      $result = Invoke-Install -Extra $script:Stubs
      $result.Code | Should -Not -Be 0
      $result.Text | Should -Match "^install-skills: braid skills install exited 4: $([regex]::Escape($Prints)); with -SkipCli .*run without -SkipCli$"
      Get-Installed $script:TargetA 'braid-demo/SKILL.md' | Should -Be "v1`n"
      @(Get-Content -LiteralPath $script:StubLog | Where-Object { $_ -notmatch '^braid skills install ' }).Count | Should -Be 0
    }

    It 'refuses a ref whose braid has no skills install --from before anything changes: <Case>' -ForEach @(
      @{ Case = 'no skills command'; Source = $null }
      @{ Case = 'skills install without --from'; Source = "arg === `"--target`"`n" }
    ) {
      (Invoke-Install -Cli -Extra $script:Stubs).Code | Should -Be 0
      Remove-Item -LiteralPath $script:StubLog
      Write-RepoFile '.agents/skills/braid-demo/SKILL.md' "old`n"
      if ($Source) { Write-RepoFile 'src/commands/skills.ts' $Source } else { Invoke-RepoGit @('rm', '-q', 'src/commands/skills.ts') }
      Invoke-RepoGit @('commit', '-q', '-am', 'an old ref')
      $commit = (& git -C $script:Repo rev-parse HEAD).Trim()

      $env:STUB_STOP_PRINTS = $script:Stopped
      $result = Invoke-Install -Cli -Extra $script:Stubs
      $result.Code | Should -Not -Be 0
      $result.Text | Should -Match "^install-skills: origin/main \($($commit.Substring(0, 7))\) is too old for this script .*nothing was changed\. Check that commit out and run its own scripts/Install-Skills\.ps1 -Ref $commit$"
      # Neither npm nor braid nor schtasks ran: the board task and the CLI are as they were.
      Test-Path -LiteralPath $script:StubLog | Should -BeFalse
      foreach ($root in @($script:TargetA, $script:TargetB)) { Get-Installed $root 'braid-demo/SKILL.md' | Should -Be "v1`n" }
    }

    It 'says nothing about a board when there is no board task' {
      $env:STUB_STOP_CODE = '1'
      $env:STUB_STOP_PRINTS = 'braid is not installed'
      $env:STUB_NO_TASK = '1'
      $env:STUB_FAIL = 'ci'
      $result = Invoke-Install -Cli -Extra $script:Stubs
      $result.Code | Should -Not -Be 0
      $result.Text | Should -Match 'npm ci exited 3: npm said why'
      $result.Text | Should -Not -Match 'board|not installed'
    }

    It 'installs the skills of the ref, not those of an earlier install or of the braid that copies them' {
      $result = Invoke-Install -Cli -Extra $script:Stubs
      $result.Code | Should -Be 0 -Because $result.Text
      Write-RepoFile '.agents/skills/braid-demo/SKILL.md' "v2`n"
      Write-RepoFile '.agents/skills/braid-demo/new.md' "new`n"
      Invoke-RepoGit @('rm', '-q', '.agents/skills/braid-demo/assets/t.md')
      Invoke-RepoGit @('add', '-A')
      Invoke-RepoGit @('commit', '-q', '-m', 'v2')
      $commit = (& git -C $script:Repo rev-parse HEAD).Trim()

      $result = Invoke-Install -Cli -Extra $script:Stubs
      $result.Code | Should -Be 0 -Because $result.Text
      $result.Text | Should -Match "skills from $($commit.Substring(0, 7)) \(origin/main\):"
      foreach ($root in @($script:TargetA, $script:TargetB)) {
        @(Get-ChildItem -LiteralPath $root -Recurse -File -Force | ForEach-Object { [System.IO.Path]::GetRelativePath($root, $_.FullName).Replace('\', '/') } | Sort-Object) |
          Should -Be @(@('braid/.braid-install.json', 'braid/SKILL.md', 'braid-demo/.braid-install.json', 'braid-demo/new.md', 'braid-demo/SKILL.md') | Sort-Object)
        Get-Installed $root 'braid/SKILL.md' | Should -Be "coordinator`n"
        Get-Installed $root 'braid-demo/SKILL.md' | Should -Be "v2`n"
        (Get-Installed $root 'braid-demo/.braid-install.json' | ConvertFrom-Json).commit | Should -Be $commit
      }
    }

    # 0100/E: the script at $before still copied the skills itself. Both scripts install this checkout's HEAD into a scratch
    # home of their own, seeded alike; the homes must then hold the same folders, bytes and stamps, but for the stamps' time.
    # Remove it when the script is meant to install something else than it did then.
    It 'leaves the same home as the script that copied the skills itself, <Case>' -ForEach @(
      @{ Case = 'with the CLI'; WithCli = $true }
      @{ Case = 'with -SkipCli'; WithCli = $false }
    ) {
      $before = '428c2fc4c20857053437664a44cdcadefc1f4087'
      $oldScript = Join-Path $TestDrive 'Install-Skills.before.ps1'
      & git -C $script:RealRoot cat-file blob "${before}:scripts/Install-Skills.ps1" > $oldScript 2> $null
      if ($LASTEXITCODE -ne 0) {
        # The release workflow checks out one commit; CI on a pull request has the history and compares.
        if ((& git -C $script:RealRoot rev-parse --is-shallow-repository) -ne 'true') { throw "commit $before is not in this clone, which is not shallow" }
        Set-ItResult -Skipped -Because "this clone is shallow and has no commit $before, whose script is compared"
        return
      }
      Get-Content -LiteralPath $oldScript -Raw | Should -Match 'Copy-Item .+ -Destination \$staging'

      # What pwsh itself writes into a home, different in each run: its startup profile, its module analysis cache (on a
      # timer) and its telemetry id. These names in its cache folder are left out, and nothing else.
      $cache = if ($IsWindows) { 'AppData/Local/Microsoft/PowerShell' } else { '.cache/powershell' }
      $ownFile = "^$([regex]::Escape($cache))/(StartupProfileData-[A-Za-z]+|ModuleAnalysisCache(-[0-9A-Fa-f]+)?|telemetry\.uuid)$"
      function Get-HomeState {
        param([string]$Root)
        foreach ($item in Get-ChildItem -LiteralPath $Root -Recurse -Force) {
          $name = [System.IO.Path]::GetRelativePath($Root, $item.FullName).Replace('\', '/')
          if ($item.PSIsContainer) { "$name/"; continue }
          if ($name -cmatch $ownFile) { continue }
          $bytes = [System.IO.File]::ReadAllBytes($item.FullName)
          $text = [System.Text.Encoding]::Latin1.GetString($bytes)
          if ($item.Name -eq '.braid-install.json') {
            # Only a time written by this run is left out, so a stamp without one differs.
            $text = $text -replace '"installedAt": "20\d\d-\d\d-\d\dT[\d:.]+Z"', '"installedAt": "now"'
          }
          "$name $([Convert]::ToHexString([System.Security.Cryptography.SHA256]::HashData([System.Text.Encoding]::Latin1.GetBytes($text))))"
        }
      }

      $env:STUB_BRAID_PRINTS = "braid $((& git -C $script:RealRoot show HEAD:package.json | Out-String | ConvertFrom-Json).version)"
      $kept = @{}; foreach ($name in @('HOME', 'USERPROFILE', 'GIT_CONFIG_COUNT', 'GIT_CONFIG_KEY_0', 'GIT_CONFIG_VALUE_0')) { $kept[$name] = [Environment]::GetEnvironmentVariable($name) }
      $states = foreach ($installer in @($oldScript, $script:Installer)) {
        $scratch = Join-Path $TestDrive ([guid]::NewGuid().ToString('n'))
        foreach ($seed in @(
            @('.claude/skills/braid/gone.md', 'an older file'), @('.claude/skills/braid/.braid-install.json', '{}'),
            @('.claude/skills/braid-old/SKILL.md', 'left the ref'), @('.claude/skills/braid-old/.braid-install.json', '{}'),
            @('.claude/skills/braid-mine/SKILL.md', 'not stamped'), @('.cursor/skills/other/SKILL.md', 'another skill'))) {
          $path = Join-Path $scratch $seed[0]
          New-Item -ItemType Directory -Force -Path (Split-Path -Parent $path) | Out-Null
          [System.IO.File]::WriteAllText($path, $seed[1])
        }
        try {
          $env:HOME = $scratch; $env:USERPROFILE = $scratch
          # The scratch home has no Git settings, so the checkout is named safe here.
          $env:GIT_CONFIG_COUNT = '1'; $env:GIT_CONFIG_KEY_0 = 'safe.directory'; $env:GIT_CONFIG_VALUE_0 = '*'
          $arguments = @('-NoProfile', '-File', $installer, '-RepositoryRoot', $script:RealRoot, '-Ref', 'HEAD') + $script:Stubs
          if (-not $WithCli) { $arguments += '-SkipCli' }
          $output = @(& pwsh @arguments 2>&1 | ForEach-Object { "$_" })
          $code = $LASTEXITCODE
        } finally {
          foreach ($name in $kept.Keys) { [Environment]::SetEnvironmentVariable($name, $kept[$name]) }
        }
        $code | Should -Be 0 -Because ($output -join "`n")
        [pscustomobject]@{ Root = $scratch; Lines = @(Get-HomeState $scratch | Sort-Object) }
      }
      $then, $now = $states
      foreach ($folder in @('.cursor/skills', '.codex/skills', '.claude/skills', '.gemini/config/skills', '.gemini/antigravity/skills', '.gemini/skills', '.braid/skills')) {
        @($then.Lines -like "$folder/braid-worker/SKILL.md *").Count | Should -Be 1 -Because "the old script installed into $folder"
      }
      # Every difference is named, not only the first.
      @(Compare-Object $then.Lines $now.Lines | ForEach-Object { "$($_.SideIndicator) $($_.InputObject)" }) -join "`n" | Should -BeNullOrEmpty
      Write-Host "compared $($then.Lines.Count) files and folders of the script at $($before.Substring(0, 7)) with this one's, ${Case}: equal"

      # The comparison sees another file in pwsh's cache folder, one changed byte and one changed stamp field.
      $extra = Join-Path $now.Root "$cache/StartupProfileData-NonInteractive.txt"
      New-Item -ItemType Directory -Force -Path (Split-Path -Parent $extra) | Out-Null
      [System.IO.File]::WriteAllText($extra, 'extra')
      @(Get-HomeState $now.Root) -like "$cache/StartupProfileData-NonInteractive.txt *" | Should -Not -BeNullOrEmpty
      Remove-Item -LiteralPath $extra
      $whole = @(Get-HomeState $now.Root)
      foreach ($file in @('.claude/skills/braid/SKILL.md', '.claude/skills/braid/.braid-install.json')) {
        $path = Join-Path $now.Root $file
        $text = [System.IO.File]::ReadAllText($path)
        [System.IO.File]::WriteAllText($path, $text.Replace($(if ($file -like '*.json') { '"HEAD"' } else { 'braid' }), 'changed'))
        @(Compare-Object $whole @(Get-HomeState $now.Root)).Count | Should -Be 2 -Because "$file changed"
        [System.IO.File]::WriteAllText($path, $text)
      }
    }

    It 'says the board is still running when a braid without stop never stopped it' {
      $env:STUB_STOP_CODE = '1'
      $env:STUB_STOP_PRINTS = $script:Unknown
      $env:STUB_FAIL = 'ci'
      $result = Invoke-Install -Cli -Extra $script:Stubs
      $result.Code | Should -Not -Be 0
      $result.Text | Should -Match 'the board is still running'
      $result.Text | Should -Not -Match 'is disabled|braid board service start'
    }

    It 'keeps a failed first stop''s output and says the task is disabled when that stop disabled it' {
      $env:STUB_STOP_CODE = '1'
      $env:STUB_STOP_PRINTS = 'braid board service: the task is disabled and its run ended, but port 8765 is still held'
      $env:STUB_FAIL = 'ci'
      $result = Invoke-Install -Cli -Extra $script:Stubs
      $result.Code | Should -Not -Be 0
      $result.Text | Should -Match 'could not stop the board task: .*port 8765 is still held'
      $result.Text | Should -Match 'the board task is disabled and will not start by itself'
    }

    It 'stops the board with the built braid before the global install when the installed one cannot' {
      $env:STUB_STOP_CODE = '1'
      $result = Invoke-Install -Cli -Extra (@('-NpmCommand', $script:StubNpm, '-BraidCommand', $script:StubBraid) + $script:Seams)
      $result.Code | Should -Be 0 -Because $result.Text
      $log = @(Get-Content -LiteralPath $script:StubLog)
      $log[4] | Should -Be 'built board service stop --if-installed'
      $log[5] | Should -Match '^npm install -g '

      Remove-Item -LiteralPath $script:StubLog
      $env:STUB_BUILT_CODE = '1'
      $failed = Invoke-Install -Cli -Extra (@('-NpmCommand', $script:StubNpm, '-BraidCommand', $script:StubBraid) + $script:Seams)
      $failed.Code | Should -Not -Be 0
      $failed.Text | Should -Match 'board service stop failed, nothing was installed'
      @(Get-Content -LiteralPath $script:StubLog | Where-Object { $_ -match 'install -g|service start' }).Count | Should -Be 0
    }

    It 'fails and installs no skills when braid --version does not match' {
      $env:STUB_BRAID_PRINTS = 'braid 0.1.0'
      $result = Invoke-Install -Cli -Extra (@('-NpmCommand', $script:StubNpm, '-BraidCommand', $script:StubBraid) + $script:Seams)
      $result.Code | Should -Not -Be 0
      $result.Text | Should -Match 'expected .braid 0\.9\.0.'
      Test-Path -LiteralPath $script:TargetA | Should -BeFalse
    }

    It 'fails and installs no skills when braid loses its exit codes and is no Volta shim' {
      $env:STUB_WAIT_CODE = '126'
      $result = Invoke-Install -Cli -Extra (@('-NpmCommand', $script:StubNpm, '-BraidCommand', $script:StubBraid) + $script:Seams)
      $result.Code | Should -Not -Be 0
      $result.Text | Should -Match 'braid wait 9999 exited 126'
      Test-Path -LiteralPath $script:TargetA | Should -BeFalse
    }

    Context 'under Volta' {
      BeforeEach {
        # Volta's layout, in a folder with a space: the launchers in bin, the installed package in its image.
        $script:Volta = Join-Path $TestDrive "vol ta $([guid]::NewGuid().ToString('n'))"
        $script:Bin = Join-Path $script:Volta 'bin'
        $script:Cli = Join-Path $script:Volta 'tools/image/packages/@exones/braid/node_modules/@exones/braid/dist/cli.js'
        New-Item -ItemType Directory -Force -Path $script:Bin, (Split-Path -Parent $script:Cli) | Out-Null
        Set-Content -LiteralPath $script:Cli -Value 'console.log("ran " + process.argv.slice(2).join(" ")); process.exit(2);'
        $script:Shim = Join-Path $script:Bin 'braid'
        Copy-Item -LiteralPath $script:StubBraid -Destination (Join-Path $script:Bin 'braid-stub.ps1')
        $script:VoltaArguments = @('-NpmCommand', $script:StubNpm, '-BraidCommand', (Join-Path $script:Bin 'braid-stub.ps1')) + $script:Seams
        # What a project that pins an old Node.js gives a plain `node`.
        $script:OldNode = Join-Path $TestDrive "old-node-$([guid]::NewGuid().ToString('n'))"
        New-Item -ItemType Directory -Path $script:OldNode | Out-Null
        [System.IO.File]::WriteAllText((Join-Path $script:OldNode 'node'), "#!/bin/sh`necho v22.19.0`nexit 1`n")
        if ($IsWindows) {
          Set-Content -LiteralPath (Join-Path $script:OldNode 'node.cmd') -Value "@echo v22.19.0`r`n@exit /b 1"
        } else {
          & chmod +x (Join-Path $script:OldNode 'node')
        }

        function Set-VoltaShim {
          Set-Content -LiteralPath $script:Shim -Value "#!/bin/bash`nvolta run `"`$(basename `$0)`" `"`$@`""
          Set-Content -LiteralPath "$script:Shim.cmd" -Value "@echo off`nvolta run %~n0 %*"
        }

        # Each written launcher, with the old node first on PATH: braid's own output and exit code.
        function Test-Launcher {
          # Git's sh runs the shell launcher on Windows.
          $sh = if ($IsWindows) { Join-Path $env:ProgramFiles 'Git/bin/sh.exe' } else { '/bin/sh' }
          $oldPath = $env:PATH
          try {
            $env:PATH = "$script:OldNode$([System.IO.Path]::PathSeparator)$oldPath"
            $runs = @({ & $sh $script:Shim.Replace('\', '/') wait 9999 2>&1 })
            if ($IsWindows) { $runs += { & "$script:Shim.cmd" wait 9999 2>&1 } } else { $runs += { & $script:Shim wait 9999 2>&1 } }
            foreach ($run in $runs) {
              $text = (@(& $run) | ForEach-Object { "$_" }) -join "`n"
              $code = $LASTEXITCODE
              $text | Should -Be 'ran wait 9999'
              $code | Should -Be 2
            }
          } finally {
            $env:PATH = $oldPath
          }
        }
      }

      It 'replaces a launcher that hides exit codes with one that runs braid whatever node is first on PATH' {
        Set-VoltaShim
        $env:STUB_SHIM = $script:Shim
        $result = Invoke-Install -Cli -Extra $script:VoltaArguments
        $result.Code | Should -Be 0 -Because $result.Text
        $result.Text | Should -Match 'replaced the Volta launcher'
        Test-Launcher
      }

      It 'replaces a launcher that keeps exit codes too, and again its own, with the full path of the selected Node.js' {
        # A Node.js in a folder with a space, first on PATH while installing.
        $nodeDir = Join-Path $TestDrive "node dir $([guid]::NewGuid().ToString('n'))"
        New-Item -ItemType Directory -Path $nodeDir | Out-Null
        $node = Join-Path $nodeDir $(if ($IsWindows) { 'node.exe' } else { 'node' })
        Copy-Item -LiteralPath (& node -p 'process.execPath') -Destination $node
        Set-VoltaShim
        $oldPath = $env:PATH
        try {
          $env:PATH = "$nodeDir$([System.IO.Path]::PathSeparator)$oldPath"
          $result = Invoke-Install -Cli -Extra $script:VoltaArguments
        } finally {
          $env:PATH = $oldPath
        }
        $result.Code | Should -Be 0 -Because $result.Text
        (Get-Content -LiteralPath $script:Shim -Raw) | Should -Match ([regex]::Escape($node.Replace('\', '/')))
        (Get-Content -LiteralPath "$script:Shim.cmd" -Raw) | Should -Match ([regex]::Escape($node))
        # Once as installed, once with the stand-in first on PATH.
        @(Get-Content -LiteralPath $script:StubLog | Where-Object { $_ -eq 'braid --version' }).Count | Should -Be 2
        Test-Launcher

        # A later install, with another Node.js selected, replaces this script's own launcher.
        $result = Invoke-Install -Cli -Extra $script:VoltaArguments
        $result.Code | Should -Be 0 -Because $result.Text
        (Get-Content -LiteralPath $script:Shim -Raw) | Should -Not -Match ([regex]::Escape($node.Replace('\', '/')))
        Test-Launcher
      }

      It 'fails and installs no skills when the new launcher does not answer with an unsupported node first on PATH' {
        Set-VoltaShim
        $env:STUB_NEEDS_NODE = '1'
        $result = Invoke-Install -Cli -Extra $script:VoltaArguments
        $result.Code | Should -Not -Be 0
        $result.Text | Should -Match 'with an unsupported node first on PATH, braid --version exited 1'
        Test-Path -LiteralPath $script:TargetA | Should -BeFalse
      }

      It 'removes a launcher link to <ProgramName> and does not write through it' -Skip:$IsWindows -ForEach @(
        @{ ProgramName = 'volta-shim'; ProgramText = 'the program of Volta' }
        @{ ProgramName = 'another-program'; ProgramText = 'volta run of another program' }
      ) {
        $program = Join-Path $script:Bin $ProgramName
        Set-Content -LiteralPath $program -Value $ProgramText
        New-Item -ItemType SymbolicLink -Path $script:Shim -Target $program | Out-Null
        $result = Invoke-Install -Cli -Extra $script:VoltaArguments
        $result.Code | Should -Be 0 -Because $result.Text
        (Get-Content -LiteralPath $program -Raw).Trim() | Should -Be $ProgramText
        Test-Launcher
      }
    }

    It 'stops the installed package''s left board and its children, installs nothing while other braid commands run, and leaves other processes alone' {
      $bin = Join-Path $TestDrive 'prefix'
      New-Item -ItemType Directory -Force -Path $bin | Out-Null
      Copy-Item -LiteralPath $script:StubBraid -Destination (Join-Path $bin 'braid-stub.ps1')
      $cli = [System.IO.Path]::GetFullPath((Join-Path $bin 'node_modules/@exones/braid/dist/cli.js'))
      $processes = @(
        @{ Id = 901; ParentId = 1; Created = '2026-01-01T10:00:00Z'; CommandLine = "cmd /C node $cli board --port 8765" }
        @{ Id = 902; ParentId = 901; Created = '2026-01-01T10:00:00Z'; CommandLine = "node `"$cli`" board --port 8765" }
        @{ Id = 903; ParentId = 902; Created = '2026-01-01T10:00:00Z'; CommandLine = 'node collect-helper.js' }
        @{ Id = 904; ParentId = 1; Created = '2026-01-01T10:00:00Z'; CommandLine = "node `"$cli`" clean --yes" }
        @{ Id = 905; ParentId = 1; Created = '2026-01-01T10:00:00Z'; CommandLine = 'node /src/braid/dist/cli.js board' }
        @{ Id = 906; ParentId = 1; Created = '2026-01-01T10:00:00Z'; CommandLine = "node $cli board service status" }
        @{ Id = 908; ParentId = 1; Created = '2026-01-01T10:00:00Z'; CommandLine = "claude -p `"run node $cli board and read it`"" }
        @{ Id = 909; ParentId = 1; Created = '2026-01-01T10:00:00Z'; CommandLine = "node other.js $cli board" }
      )
      $env:STUB_PROCESSES = Join-Path $TestDrive 'processes.json'
      $processes | ConvertTo-Json | Set-Content -LiteralPath $env:STUB_PROCESSES
      $result = Invoke-Install -Cli -Extra (@('-NpmCommand', $script:StubNpm, '-BraidCommand', (Join-Path $bin 'braid-stub.ps1')) + $script:Seams)
      $result.Code | Should -Not -Be 0 -Because $result.Text
      $result.Text | Should -Match 'stopped the board processes left running: 901, 902, 903'
      $result.Text | Should -Match 'braid commands still run after 0s: braid clean --yes \(process 904\); braid board service status \(process 906\)\. Nothing was installed and the old braid is unchanged\. Run this script again once they have ended, or with a longer -WaitSeconds'
      $result.Text | Should -Not -Match 'process 90[589]'
      $log = @(Get-Content -LiteralPath $script:StubLog)
      @($log | Where-Object { $_ -match '^stop ' }) | Should -Be @('stop 901', 'stop 902', 'stop 903')
      @($log | Where-Object { $_ -match '^npm install|^braid (--version|skills)' }).Count | Should -Be 0
      Test-Path -LiteralPath $script:TargetA | Should -BeFalse

      # Run again once the two commands have ended: it installs, after the board's processes are stopped.
      Remove-Item -LiteralPath $script:StubLog
      $processes | Where-Object { $_.Id -notin 904, 906 } | ConvertTo-Json | Set-Content -LiteralPath $env:STUB_PROCESSES
      $result = Invoke-Install -Cli -Extra (@('-NpmCommand', $script:StubNpm, '-BraidCommand', (Join-Path $bin 'braid-stub.ps1')) + $script:Seams)
      $result.Code | Should -Be 0 -Because $result.Text
      $log = @(Get-Content -LiteralPath $script:StubLog)
      [array]::IndexOf($log, 'stop 903') | Should -BeLessThan ([array]::IndexOf($log, @($log | Where-Object { $_ -match '^npm install -g' })[0]))
    }

    It 'finds the installed braid as npm''s braid.cmd starts it, with a doubled separator' {
      $bin = Join-Path $TestDrive 'npm prefix'
      New-Item -ItemType Directory -Force -Path $bin | Out-Null
      Copy-Item -LiteralPath $script:StubBraid -Destination (Join-Path $bin 'braid-stub.ps1')
      # cmd-shim writes "%dp0%\node_modules\...", and %~dp0 ends in a separator.
      $cli = [System.IO.Path]::GetFullPath($bin) + '\\node_modules\@exones\braid\dist\cli.js'
      $env:STUB_PROCESSES = Join-Path $TestDrive 'doubled.json'
      @(
        @{ Id = 911; ParentId = 1; Created = '2026-01-01T10:00:00Z'; CommandLine = "`"C:\Program Files\nodejs\node.exe`"  `"$cli`" board --service" }
        @{ Id = 912; ParentId = 1; Created = '2026-01-01T10:00:00Z'; CommandLine = "`"node`"  `"$cli`" wait 0001" }
        @{ Id = 913; ParentId = 1; Created = '2026-01-01T10:00:00Z'; CommandLine = "`"cmd.exe`" /C node $cli board --service" }
      ) | ConvertTo-Json | Set-Content -LiteralPath $env:STUB_PROCESSES
      $result = Invoke-Install -Cli -Extra (@('-NpmCommand', $script:StubNpm, '-BraidCommand', (Join-Path $bin 'braid-stub.ps1')) + $script:Seams)
      $result.Code | Should -Not -Be 0 -Because $result.Text
      $result.Text | Should -Match 'stopped the board processes left running: 911, 913'
      $result.Text | Should -Match 'braid commands still run after 0s: braid wait 0001 \(process 912\)\.'
    }

    It 'installs when the other braid command ends within the wait' {
      $bin = Join-Path $TestDrive 'ends'
      New-Item -ItemType Directory -Force -Path $bin | Out-Null
      Copy-Item -LiteralPath $script:StubBraid -Destination (Join-Path $bin 'braid-stub.ps1')
      $cli = [System.IO.Path]::GetFullPath((Join-Path $bin 'node_modules/@exones/braid/dist/cli.js'))
      $env:STUB_PROCESSES = Join-Path $TestDrive 'ends.json'
      ConvertTo-Json -InputObject @(@{ Id = 914; ParentId = 1; Created = '2026-01-01T10:00:00Z'; CommandLine = "node `"$cli`" wait 0001" }) | Set-Content -LiteralPath $env:STUB_PROCESSES
      # The first two listings (the board stop's and the wait's first) show the command, later ones don't.
      Set-Content -LiteralPath $script:StubList -Value 'Add-Content -LiteralPath "$env:STUB_PROCESSES.listings" -Value x; if (@(Get-Content -LiteralPath "$env:STUB_PROCESSES.listings").Count -le 2) { Get-Content -LiteralPath $env:STUB_PROCESSES -Raw | ConvertFrom-Json }'
      $arguments = @('-NpmCommand', $script:StubNpm, '-BraidCommand', (Join-Path $bin 'braid-stub.ps1')) + $script:Seams
      $arguments[$arguments.IndexOf('-WaitSeconds') + 1] = '30'
      $result = Invoke-Install -Cli -Extra $arguments
      $result.Code | Should -Be 0 -Because $result.Text
      $result.Text | Should -Match 'waiting up to 30s for running braid commands: process 914: '
      @(Get-Content -LiteralPath $script:StubLog | Where-Object { $_ -match '^npm install -g ' }).Count | Should -Be 1
    }

    Context 'a braid command that outlasts the wait' {
      BeforeEach {
        $bin = Join-Path $TestDrive "outlasts-$([guid]::NewGuid().ToString('n'))"
        New-Item -ItemType Directory -Force -Path $bin | Out-Null
        Copy-Item -LiteralPath $script:StubBraid -Destination (Join-Path $bin 'braid-stub.ps1')
        $cli = [System.IO.Path]::GetFullPath((Join-Path $bin 'node_modules/@exones/braid/dist/cli.js'))
        $env:STUB_PROCESSES = Join-Path $bin 'processes.json'
        ConvertTo-Json -InputObject @(@{ Id = 915; ParentId = 1; Created = '2026-01-01T10:00:00Z'; CommandLine = "node `"$cli`" wait 0001" }) | Set-Content -LiteralPath $env:STUB_PROCESSES
        $script:Held = @('-NpmCommand', $script:StubNpm, '-BraidCommand', (Join-Path $bin 'braid-stub.ps1')) + $script:Seams
      }

      It 'installs nothing and starts the board again when the task was enabled' {
        $env:STUB_STOP_PRINTS = $script:Stopped
        $env:STUB_START_PRINTS = 'braid board service: started the board on port 8765'
        $result = Invoke-Install -Cli -Extra $script:Held
        $result.Code | Should -Not -Be 0
        $result.Text | Should -Match 'braid wait 0001 \(process 915\)\. Nothing was installed'
        $result.Text | Should -Match 'started the board on port 8765'
        $result.Text | Should -Match 'the installed braid is untouched; the board task was started again'
        $log = @(Get-Content -LiteralPath $script:StubLog)
        @($log | Where-Object { $_ -match '^npm install' }).Count | Should -Be 0
        $log[-1] | Should -Be 'braid board service start --if-installed'
      }

      It 'leaves a board task that was disabled before as it was' {
        $env:STUB_STOP_PRINTS = $script:Stopped
        $env:STUB_TASK_DISABLED = '1'
        $result = Invoke-Install -Cli -Extra $script:Held
        $result.Code | Should -Not -Be 0
        $result.Text | Should -Match "the board task was disabled before this run and stays disabled; to start it: $([regex]::Escape($script:ByHand))"
        @(Get-Content -LiteralPath $script:StubLog | Where-Object { $_ -match 'service start|^npm install|^schtasks' }).Count | Should -Be 0
      }

      It 'starts nothing and says nothing about a board when there is no task' {
        $env:STUB_NO_TASK = '1'
        $result = Invoke-Install -Cli -Extra $script:Held
        $result.Code | Should -Not -Be 0
        $result.Text | Should -Match 'Nothing was installed'
        $result.Text | Should -Not -Match 'board'
        @(Get-Content -LiteralPath $script:StubLog | Where-Object { $_ -match 'service start|^npm install' }).Count | Should -Be 0
      }

      It 'starts the board with the built braid when only that one could stop it' {
        $env:STUB_STOP_CODE = '1'
        $env:STUB_STOP_PRINTS = $script:Unknown
        $env:STUB_BUILT_PRINTS = $script:Stopped
        $result = Invoke-Install -Cli -Extra $script:Held
        $result.Code | Should -Not -Be 0
        $result.Text | Should -Match 'the board task was started again'
        @(Get-Content -LiteralPath $script:StubLog)[-1] | Should -Be 'built board service start --if-installed'
      }

      It 'says how to start the board when starting it again fails' {
        $env:STUB_STOP_PRINTS = $script:Stopped
        $env:STUB_START_PRINTS = 'braid board service: port 8765 is held'
        $env:STUB_START_CODE = '1'
        $result = Invoke-Install -Cli -Extra $script:Held
        $result.Code | Should -Not -Be 0
        $result.Text | Should -Match 'Nothing was installed'
        $result.Text | Should -Match 'port 8765 is held'
        $result.Text | Should -Match "if the task is disabled or not running, start it with: $([regex]::Escape($script:ByHand))"
      }
    }

    Context 'stopping the left board' {
      BeforeEach {
        $script:Bin = Join-Path $TestDrive "tree-$([guid]::NewGuid().ToString('n'))"
        New-Item -ItemType Directory -Force -Path $script:Bin | Out-Null
        Copy-Item -LiteralPath $script:StubBraid -Destination (Join-Path $script:Bin 'braid-stub.ps1')
        $script:Cli = [System.IO.Path]::GetFullPath((Join-Path $script:Bin 'node_modules/@exones/braid/dist/cli.js'))

        # A made-up process. The ids are above what Linux gives out and odd (Windows gives multiples of 4),
        # and the stop is stubbed. $At is the minute it was created; -1 says its creation time can't be read.
        function New-Row {
          param([int]$Id, [int]$ParentId, [int]$At, [string]$CommandLine = 'node helper.js')
          $row = @{ Id = $Id; ParentId = $ParentId; CommandLine = $CommandLine }
          if ($At -ge 0) { $row.Created = '2026-01-01T10:{0:d2}:00Z' -f $At }
          return $row
        }
        function Invoke-Stop {
          param([object[]]$Rows, [object[]]$Later, [int]$Code = 0)
          $env:STUB_PROCESSES = Join-Path $script:Bin 'processes.json'
          ConvertTo-Json -InputObject @($Rows) | Set-Content -LiteralPath $env:STUB_PROCESSES
          if ($Later) {
            $env:STUB_LATER = Join-Path $script:Bin 'later.json'
            ConvertTo-Json -InputObject @($Later) | Set-Content -LiteralPath $env:STUB_LATER
          }
          $result = Invoke-Install -Cli -Extra (@('-NpmCommand', $script:StubNpm, '-BraidCommand', (Join-Path $script:Bin 'braid-stub.ps1')) + $script:Seams)
          $result.Code | Should -Be $Code -Because $result.Text
          $stops = @(Get-Content -LiteralPath $script:StubLog | Where-Object { $_ -match '^stop ' } | ForEach-Object { [int]$_.Substring(5) })
          return [pscustomobject]@{ Text = $result.Text; Stops = $stops }
        }
      }

      It 'leaves an older process that has the board''s id as its parent id, and what that one started' {
        $run = Invoke-Stop @(
          New-Row 5000001 1 10 "node `"$script:Cli`" board --port 8765"
          New-Row 5000003 5000001 11
          New-Row 5000005 5000001 5 'node t3 serve'
          New-Row 5000007 5000005 20 'claude agent'
        )
        $run.Stops | Should -Be @(5000001, 5000003)
        $run.Text | Should -Match 'stopped the board processes left running: 5000001, 5000003'
        $run.Text | Should -Not -Match '500000[57]'
      }

      It 'checks the creation time at every level of the tree' {
        $run = Invoke-Stop @(
          New-Row 5000001 1 10 "node `"$script:Cli`" board"
          New-Row 5000003 5000001 12
          New-Row 5000005 5000003 11 'node t3 serve'
          New-Row 5000007 5000005 20 'claude agent'
          New-Row 5000009 5000003 12
          New-Row 5000011 5000009 13
        )
        $run.Stops | Should -Be @(5000001, 5000003, 5000009, 5000011)
      }

      It 'stops no board and counts no child whose creation time can''t be read, and says so' {
        $run = Invoke-Stop @(
          New-Row 5000001 1 -1 "node `"$script:Cli`" board"
          New-Row 5000003 5000001 11 'node under-the-unread-board.js'
          New-Row 5000005 1 10 "node `"$script:Cli`" board --service --port 8765"
          New-Row 5000007 5000005 -1 'node unread-child.js'
          New-Row 5000009 5000007 12 'node under-the-unread-child.js'
        )
        $run.Stops | Should -Be @(5000005)
        $run.Text | Should -Match 'not stopped, its creation time can''t be read: process 5000001: '
        $run.Text | Should -Match 'not stopped, its creation time can''t be read: process 5000007: '
      }

      It 'leaves a process whose id is another process''s, or nobody''s, right before the stop' {
        $board = New-Row 5000001 1 10 "node `"$script:Cli`" board"
        $run = Invoke-Stop -Rows @($board; New-Row 5000003 5000001 11; New-Row 5000005 5000001 11; New-Row 5000007 5000001 11) `
          -Later @($board; New-Row 5000003 1 30 'node someone-else.js'; New-Row 5000007 5000001 -1)
        $run.Stops | Should -Be @(5000001)
        $run.Text | Should -Match 'stopped the board processes left running: 5000001\b(?!,)'
        $run.Text | Should -Match 'not stopped, no longer the same process: process 5000003'
        $run.Text | Should -Match 'not stopped, gone, or couldn''t be read again: process 5000005'
        $run.Text | Should -Match 'not stopped, no longer the same process: process 5000007'
      }

      It 'does not report a failed stop as stopped' {
        $env:STUB_STOP_FAILS = '5000003'
        $run = Invoke-Stop @(
          New-Row 5000001 1 10 "node `"$script:Cli`" board"
          New-Row 5000003 5000001 11
        )
        $run.Stops | Should -Be @(5000001)
        $run.Text | Should -Match 'stopped the board processes left running: 5000001\b(?!,)'
        $run.Text | Should -Match 'not stopped, the stop failed: process 5000003: access is denied'
      }

      It 'stops only a serving board: <Line> is <Kind>' -ForEach @(
        @{ Line = 'board'; Kind = 'served' }
        @{ Line = 'board --no-open --no-pause'; Kind = 'served' }
        @{ Line = 'board --service --no-open --port 8765 --host tailscale'; Kind = 'served' }
        @{ Line = 'board --demo-not-ready --project "my project"'; Kind = 'served' }
        @{ Line = 'board --url'; Kind = 'waited for' }
        @{ Line = 'board --url --port 8765'; Kind = 'waited for' }
        @{ Line = 'board --port 8765 --url'; Kind = 'waited for' }
        @{ Line = 'board --help'; Kind = 'waited for' }
        @{ Line = 'board service status'; Kind = 'waited for' }
        @{ Line = 'board --later-option'; Kind = 'waited for' }
        @{ Line = 'board --demo-url'; Kind = 'waited for' }
      ) {
        $run = Invoke-Stop @(New-Row 5000001 1 10 "node `"$script:Cli`" $Line") -Code $(if ($Kind -eq 'served') { 0 } else { 1 })
        if ($Kind -eq 'served') {
          $run.Stops | Should -Be @(5000001)
        } else {
          $run.Stops | Should -BeNullOrEmpty
          $run.Text | Should -Match 'braid commands still run after 0s: braid board .*\(process 5000001\)'
        }
      }

      It 'knows every option of a serving board' {
        $source = Get-Content -LiteralPath (Join-Path $PSScriptRoot '../../src/commands/board.ts') -Raw
        $list = [regex]::Match($source, 'const flags = \[(?<flags>[^\]]*)\];').Groups['flags'].Value
        $flags = @([regex]::Matches($list, '"(--[a-z0-9-]+)"') | ForEach-Object { $_.Groups[1].Value })
        $flags.Count | Should -BeGreaterThan 0
        $rows = @(for ($i = 0; $i -lt $flags.Count; $i++) { New-Row (5000001 + 2 * $i) 1 10 "node `"$script:Cli`" board $($flags[$i])" })
        (Invoke-Stop $rows).Stops.Count | Should -Be $flags.Count
      }
    }

    It 'tries npm install -g again after a failure and then succeeds' {
      @'
Add-Content -LiteralPath $env:STUB_LOG -Value ("npm " + ($args -join ' '))
if ($args[0] -eq 'run') { New-Item -ItemType Directory -Force -Path dist | Out-Null }
if ($args[0] -eq 'pack') { Set-Content -LiteralPath (Join-Path $args[2] 'exones-braid-0.9.0.tgz') -Value 'tgz' }
if ($args[0] -eq 'install' -and @(Get-Content -LiteralPath $env:STUB_LOG | Where-Object { $_ -match '^npm install' }).Count -lt 3) { Write-Output 'EBUSY'; exit 126 }
exit 0
'@ | Set-Content -LiteralPath $script:StubNpm
      $result = Invoke-Install -Cli -Extra $script:Stubs
      $result.Code | Should -Be 0 -Because $result.Text
      @(Get-Content -LiteralPath $script:StubLog | Where-Object { $_ -match '^npm install' }).Count | Should -Be 3
      $result.Text | Should -Match 'npm install -g exited 126; trying again'
    }

    It 'names the processes in the way when npm install -g keeps failing' {
      $bin = Join-Path $TestDrive 'held'
      New-Item -ItemType Directory -Force -Path $bin | Out-Null
      Copy-Item -LiteralPath $script:StubBraid -Destination (Join-Path $bin 'braid-stub.ps1')
      $cli = [System.IO.Path]::GetFullPath((Join-Path $bin 'node_modules/@exones/braid/dist/cli.js'))
      # The command starts only once npm install runs, so the wait before it sees nothing.
      $env:STUB_PROCESSES = Join-Path $TestDrive 'held.json'
      $env:STUB_HELD_BY_INSTALL = Join-Path $TestDrive 'held-by-install.json'
      ConvertTo-Json -InputObject @(@{ Id = 907; ParentId = 1; Created = '2026-01-01T10:00:00Z'; CommandLine = "node $cli wait 0001" }) | Set-Content -LiteralPath $env:STUB_HELD_BY_INSTALL
      $env:STUB_FAIL = 'install -g'
      $result = Invoke-Install -Cli -Extra (@('-NpmCommand', $script:StubNpm, '-BraidCommand', (Join-Path $bin 'braid-stub.ps1')) + $script:Seams)
      $result.Code | Should -Not -Be 0
      $result.Text | Should -Match 'npm install -g exited 3: npm said why; processes in the way: process 907: .*wait 0001'
      @(Get-Content -LiteralPath $script:StubLog | Where-Object { $_ -match '^npm install -g ' }).Count | Should -Be 3
    }

    It 'fails when an npm step fails' {
      $env:STUB_FAIL = 'run build'
      $result = Invoke-Install -Cli -Extra (@('-NpmCommand', $script:StubNpm, '-BraidCommand', $script:StubBraid) + $script:Seams)
      $result.Code | Should -Not -Be 0
      $result.Text | Should -Match 'npm run build exited 3'
      Test-Path -LiteralPath $script:TargetA | Should -BeFalse
    }

    It 'fails when the ref has no package.json' {
      Invoke-RepoGit @('rm', '-q', 'package.json')
      Invoke-RepoGit @('commit', '-q', '-m', 'drop package')
      $result = Invoke-Install -Cli -Extra (@('-NpmCommand', $script:StubNpm, '-BraidCommand', $script:StubBraid) + $script:Seams)
      $result.Code | Should -Not -Be 0
      $result.Text | Should -Match 'no package.json'
    }

    It 'runs no npm with -SkipCli, only the installed braid''s skills install, and records no CLI version' {
      $result = Invoke-Install -Extra @('-NpmCommand', $script:StubNpm, '-BraidCommand', $script:StubBraid)
      $result.Code | Should -Be 0 -Because $result.Text
      @(Get-Content -LiteralPath $script:StubLog).Count | Should -Be 1
      Get-Content -LiteralPath $script:StubLog | Should -Match '^braid skills install --from '
      (Get-Installed $script:TargetA 'braid/.braid-install.json' | ConvertFrom-Json).PSObject.Properties.Name | Should -Not -Contain 'cliVersion'
    }
  }
}
