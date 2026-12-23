#Requires -Version 7.6
# scripts/Test-PlanDocs.ps1, the plan-only docs check: which files it looks at, and that it fails when
# `braid check` or the link checker does. The script runs from a copy under $TestDrive beside a stand-in
# CLI and link checker (the real checker has its own suite), so no build is needed.

BeforeAll {
  $script:ToolRoot = Join-Path $TestDrive 'tool'
  New-Item -ItemType Directory -Force -Path (Join-Path $script:ToolRoot 'scripts'), (Join-Path $script:ToolRoot 'dist') | Out-Null
  Copy-Item -LiteralPath (Join-Path $PSScriptRoot '../../scripts/Test-PlanDocs.ps1') -Destination (Join-Path $script:ToolRoot 'scripts')
  $script:Script = Join-Path $script:ToolRoot 'scripts/Test-PlanDocs.ps1'
  # `braid check`: fails when the repository holds a file named BAD-BRIEF.
  Set-Content -LiteralPath (Join-Path $script:ToolRoot 'dist/cli.js') -Value @'
if (require('node:fs').existsSync('BAD-BRIEF')) { console.log('bad brief'); process.exit(2) }
'@
  Set-Content -LiteralPath (Join-Path $script:ToolRoot 'dist/package.json') -Value '{"type":"commonjs"}'
  # The link checker: names every listed file whose text holds BROKEN.
  Set-Content -LiteralPath (Join-Path $script:ToolRoot 'scripts/check-markdown-links.mjs') -Value @'
import fs from 'node:fs'
const files = fs.readFileSync(0, 'utf8').split('\n').map((f) => f.trim()).filter(Boolean)
const issues = files.filter((f) => fs.readFileSync(`${process.argv[2]}/${f}`, 'utf8').includes('BROKEN')).map((file) => ({ file, reason: 'broken link' }))
console.log(JSON.stringify(issues))
'@

  function Invoke-RepoGit {
    param([Parameter(Mandatory)][string[]]$GitArguments)
    & git -C $script:Work -c user.name=t -c user.email=t@example.com -c core.autocrlf=false @GitArguments
    if ($LASTEXITCODE -ne 0) { throw "git $($GitArguments -join ' ') exited $LASTEXITCODE" }
  }

  function Set-RepoFile {
    param([Parameter(Mandatory)][string]$Relative, [string]$Text = 'x')
    $path = Join-Path $script:Work $Relative
    New-Item -ItemType Directory -Force -Path (Split-Path -Parent $path) | Out-Null
    [System.IO.File]::WriteAllText($path, "$Text`n")
  }

  function Save-Commit {
    Invoke-RepoGit @('add', '-A')
    Invoke-RepoGit @('commit', '-q', '--allow-empty', '-m', 'c')
    return (Invoke-RepoGit @('rev-parse', 'HEAD'))
  }

  function Invoke-PlanDocs {
    param([string[]]$Extra = @())
    $output = & pwsh @(@('-NoProfile', '-File', $script:Script, '-RepositoryRoot', $script:Work) + $Extra) 2>&1
    return [pscustomobject]@{ Code = $LASTEXITCODE; Text = ($output -join "`n") }
  }
}

Describe 'Test-PlanDocs.ps1' {
  BeforeEach {
    $script:Work = Join-Path $TestDrive ([guid]::NewGuid().ToString('n'))
    New-Item -ItemType Directory -Path $script:Work | Out-Null
    Invoke-RepoGit @('init', '-q')
    Set-RepoFile 'braids/0001-a/brief.md' 'BROKEN before the change'
    Set-RepoFile 'README.md' 'BROKEN outside braids and epics'
    $script:Base = Save-Commit
  }

  It 'checks only the Markdown files under braids and epics that changed between -Base and -Head' {
    Set-RepoFile 'braids/0002-b/brief.md'
    Set-RepoFile 'epics/1/notes.md'
    Set-RepoFile 'docs/other.md' 'BROKEN'
    Save-Commit | Out-Null
    $run = Invoke-PlanDocs @('-Base', $script:Base)
    $run.Code | Should -Be 0 -Because $run.Text
    $run.Text | Should -Match 'links: 2 files, 0 problems'
    $run.Text | Should -Match 'plan-docs: passed'
  }

  It 'checks every Markdown file under braids and epics without -Base, and fails on a broken link' {
    $run = Invoke-PlanDocs
    $run.Code | Should -Be 1
    $run.Text | Should -Match 'braids/0001-a/brief\.md: broken link'
    $run.Text | Should -Not -Match 'README'
  }

  It 'fails when braid check fails' {
    Set-RepoFile 'BAD-BRIEF'
    Save-Commit | Out-Null
    $run = Invoke-PlanDocs @('-Base', $script:Base)
    $run.Code | Should -Be 1
    $run.Text | Should -Match 'braid check failed'
  }

  It 'says so when no Markdown file changed' {
    Set-RepoFile 'docs/other.md'
    Save-Commit | Out-Null
    $run = Invoke-PlanDocs @('-Base', $script:Base)
    $run.Code | Should -Be 0 -Because $run.Text
    $run.Text | Should -Match 'links: no changed Markdown files'
  }

  It 'fails on trailing whitespace in a changed file under braids, as the docs gate does' {
    Set-RepoFile 'braids/0002-b/report.md' "one`ntwo  "
    Save-Commit | Out-Null
    $run = Invoke-PlanDocs @('-Base', $script:Base)
    $run.Code | Should -Be 1 -Because $run.Text
    $run.Text | Should -Match 'trailing whitespace or CR line ending in braids/0002-b/report\.md:2'
    Set-RepoFile 'braids/0002-b/report.md' "one`ntwo"
    Save-Commit | Out-Null
    (Invoke-PlanDocs @('-Base', $script:Base)).Code | Should -Be 0
  }

  It 'link-checks every tracked Markdown file, also outside braids, when a file under braids is deleted or renamed' {
    Set-RepoFile 'README.md' 'BROKEN link to a braid'
    Set-RepoFile 'inspiration/x.md' 'BROKEN reference'
    $script:Base = Save-Commit
    Invoke-RepoGit @('mv', 'braids/0001-a', 'braids/0001-renamed')
    Set-RepoFile 'braids/0001-renamed/brief.md' 'BROKEN before the change'
    Save-Commit | Out-Null
    $run = Invoke-PlanDocs @('-Base', $script:Base)
    $run.Code | Should -Be 1 -Because $run.Text
    $run.Text | Should -Match 'README\.md: broken link'
    $run.Text | Should -Not -Match 'inspiration'
  }

  It 'exits 2 when the CLI is not built or git cannot list the files' {
    $run = Invoke-PlanDocs @('-Base', 'no-such-revision')
    $run.Code | Should -Be 2
    Rename-Item -LiteralPath (Join-Path $script:ToolRoot 'dist/cli.js') -NewName 'cli.js.off'
    try {
      (Invoke-PlanDocs).Code | Should -Be 2
    }
    finally {
      Rename-Item -LiteralPath (Join-Path $script:ToolRoot 'dist/cli.js.off') -NewName 'cli.js'
    }
  }
}
