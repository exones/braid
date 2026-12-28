#Requires -Version 7.6
# Guards the local publish path, scripts/Publish-Npm.ps1: it publishes only the one proven tarball of the
# public package, to the npm registry, without lifecycle scripts, with a token file it removes, and
# prints no token. The script runs from a copy under $TestDrive with a stand-in infisical, toolchain and
# npm: nothing is read from Infisical and nothing is published.

BeforeAll {
  $script:Token = 'npm_test_0123456789abcdefghij'
  $script:Source = Join-Path $PSScriptRoot '../../scripts/Publish-Npm.ps1'
  $script:Node = (Get-Command node -CommandType Application | Select-Object -First 1).Source

  # A toolchain folder: a real node, and an npm that records what it was asked and the token file it got.
  $script:Bin = Join-Path $TestDrive 'toolchain'
  New-Item -ItemType Directory -Force -Path (Join-Path $script:Bin 'node_modules/npm/bin') | Out-Null
  Copy-Item -LiteralPath $script:Node -Destination (Join-Path $script:Bin $(if ($IsWindows) { 'node.exe' } else { 'node' }))
  Set-Content -LiteralPath (Join-Path $script:Bin 'node_modules/npm/bin/npm-cli.js') -Value @'
const fs = require('node:fs')
const args = process.argv.slice(2)
const config = args[args.indexOf('--userconfig') + 1]
fs.writeFileSync(process.env.NPM_RECORD, JSON.stringify({ args, npmrc: fs.readFileSync(config, 'utf8') }))
process.exit(Number(process.env.NPM_EXIT ?? 0))
'@

  # infisical: answers with the secrets listed in INFISICAL_ANSWER.
  $script:Path = Join-Path $TestDrive 'path'
  New-Item -ItemType Directory -Force -Path $script:Path | Out-Null
  Set-Content -LiteralPath (Join-Path $script:Path 'infisical.ps1') -Value @'
Write-Output $env:INFISICAL_ANSWER
exit 0
'@

  function New-Package {
    param([string]$Version = '0.1.0', [bool]$Private = $false, [string[]]$Tarballs = @('exones-braid-0.1.0.tgz'))
    $repo = Join-Path $TestDrive ([guid]::NewGuid().ToString('n'))
    New-Item -ItemType Directory -Force -Path (Join-Path $repo 'scripts'), (Join-Path $repo 'artifacts/package') | Out-Null
    Copy-Item -LiteralPath $script:Source -Destination (Join-Path $repo 'scripts')
    Set-Content -LiteralPath (Join-Path $repo 'scripts/Install-NodeToolchain.ps1') -Value "function Resolve-BraidNodeToolchain { if (`$env:BRAID_NODE_LINE) { throw 'BRAID_NODE_LINE reached the toolchain' }; '$($script:Bin)' }"
    Set-Content -LiteralPath (Join-Path $repo 'package.json') -Value (@{ name = '@exones/braid'; version = $Version; private = $Private } | ConvertTo-Json)
    foreach ($name in $Tarballs) { Set-Content -LiteralPath (Join-Path $repo "artifacts/package/$name") -Value 'tgz' }
    return $repo
  }

  function Invoke-Publish {
    param([Parameter(Mandatory)][string]$Repo, [int]$Secrets = 1, [int]$NpmExit = 0, [string]$Line)
    $record = Join-Path $Repo 'npm-record.json'
    $answer = ConvertTo-Json -AsArray -InputObject @(for ($i = 0; $i -lt $Secrets; $i++) { @{ secretKey = 'npm_braid_access_token'; secretValue = $script:Token } })
    $saved = @{}
    $set = @{
      PATH = "$($script:Path)$([System.IO.Path]::PathSeparator)$env:PATH"
      BRAID_INFISICAL_PROJECT_ID = 'test-project'; BRAID_INFISICAL_ENV = $null; BRAID_INFISICAL_SECRET = $null
      INFISICAL_ANSWER = $answer; NPM_RECORD = $record; NPM_EXIT = "$NpmExit"
      BRAID_NODE_LINE = $(if ($Line) { $Line } else { $null })
    }
    foreach ($name in $set.Keys) {
      $saved[$name] = [Environment]::GetEnvironmentVariable($name)
      [Environment]::SetEnvironmentVariable($name, $set[$name])
    }
    try {
      $output = & pwsh -NoProfile -File (Join-Path $Repo 'scripts/Publish-Npm.ps1') 2>&1
      $code = $LASTEXITCODE
    }
    finally {
      foreach ($name in $saved.Keys) { [Environment]::SetEnvironmentVariable($name, $saved[$name]) }
    }
    $npm = if (Test-Path -LiteralPath $record) { Get-Content -Raw -LiteralPath $record | ConvertFrom-Json } else { $null }
    return [pscustomobject]@{ Code = $code; Text = ($output -join "`n"); Npm = $npm }
  }
}

Describe 'Publish-Npm.ps1' {
  It 'publishes the one proven tarball to the npm registry, without scripts, and removes the token file' {
    $repo = New-Package
    $run = Invoke-Publish $repo
    $run.Code | Should -Be 0 -Because $run.Text
    $arguments = @($run.Npm.args)
    $arguments.Count | Should -Be 7
    $arguments[0..4] -join ' ' | Should -Be 'publish --ignore-scripts --access public --userconfig'
    [System.IO.Path]::GetFullPath($arguments[6]) | Should -Be ([System.IO.Path]::GetFullPath((Join-Path $repo 'artifacts/package/exones-braid-0.1.0.tgz')))
    $run.Npm.npmrc | Should -Be "//registry.npmjs.org/:_authToken=$($script:Token)`n"
    Test-Path -LiteralPath $arguments[5] | Should -BeFalse
    $run.Text | Should -Not -Match $script:Token
  }

  It 'takes the 26 line when the shell still names another in BRAID_NODE_LINE' {
    $run = Invoke-Publish (New-Package) -Line '24'
    $run.Code | Should -Be 0 -Because $run.Text
    $run.Npm | Should -Not -BeNullOrEmpty
  }

  It 'gives npm''s exit code and still removes the token file when the publish fails' {
    $run = Invoke-Publish (New-Package) -NpmExit 7
    $run.Code | Should -Be 7
    Test-Path -LiteralPath @($run.Npm.args)[5] | Should -BeFalse
    $run.Text | Should -Not -Match 'published @exones'
  }

  It 'runs no npm when <case>' -ForEach @(
    @{ case = 'the package is private'; package = @{ Private = $true }; secrets = 1 }
    @{ case = 'the version is not the one it publishes'; package = @{ Version = '0.2.0' }; secrets = 1 }
    @{ case = 'there is no proven tarball'; package = @{ Tarballs = @() }; secrets = 1 }
    @{ case = 'Infisical has no such secret'; package = @{}; secrets = 0 }
    @{ case = 'Infisical has two such secrets'; package = @{}; secrets = 2 }
  ) {
    $run = Invoke-Publish (New-Package @package) -Secrets $secrets
    $run.Code | Should -Not -Be 0
    $run.Npm | Should -BeNullOrEmpty
    $run.Text | Should -Not -Match $script:Token
  }
}
