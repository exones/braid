#Requires -Version 7.6
# Guards the trusted-publishing shape of .github/workflows/release.yml: OIDC
# (id-token: write on the publishing job only), no npm token, a manual
# confirm=publish dispatch as the only trigger, Node.js 26, the npm 11.5.1 gate,
# and npm publish of the job's own tarball only when publication is enabled.
# Reads the workflow and edited copies under TestDrive; never dispatches or edits it.

BeforeAll {
  $script:RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
  $script:WorkflowPath = Join-Path $script:RepoRoot '.github/workflows/release.yml'

  . (Join-Path $PSScriptRoot 'WorkflowYaml.ps1')

  function Test-NpmPublish([string]$Script) {
    # `(& npm --version)` is the toolchain probe; only the publish call counts.
    return $Script -match '&\s+npm\s+@publishArgs\b' -or $Script -match '(?m)^\s*npm\s+publish\b'
  }

  # Returns one "<code>: <detail>" line per broken property; throws when the
  # file is missing or unreadable.
  function Get-ReleaseFindings([string]$Path) {
    if (-not (Test-Path -LiteralPath $Path -PathType Leaf)) { throw "missing $Path" }
    $text = [System.IO.File]::ReadAllText($Path).Replace("`r`n", "`n")
    $doc = ConvertFrom-WorkflowYaml $text
    $jobs = Get-Value $doc 'jobs'
    if ($jobs -isnot [System.Collections.IDictionary] -or $jobs.Count -eq 0) { throw "$Path has no jobs" }
    $f = [System.Collections.Generic.List[string]]::new()

    foreach ($name in 'NPM_TOKEN', 'NODE_AUTH_TOKEN') {
      if ($text -match "(?<![A-Za-z0-9_])$name(?![A-Za-z0-9_])") { $f.Add("token: the workflow names $name") }
    }

    $on = Get-Value $doc 'on'
    if ($on -isnot [System.Collections.IDictionary] -or (@($on.Keys) -join ',') -ne 'workflow_dispatch' -or
      $null -eq (Get-Value $on 'workflow_dispatch', 'inputs', 'confirm')) {
      $f.Add('trigger: the only trigger must be workflow_dispatch with the confirm input')
    }

    $rootPermissions = Get-Value $doc 'permissions'
    if ($rootPermissions -isnot [System.Collections.IDictionary] -or $rootPermissions.Contains('id-token')) {
      $f.Add('id-token: workflow-level permissions must be a map without id-token')
    }

    $publishJobs = @($jobs.Keys | Where-Object { @(Get-Value $jobs[$_] 'steps') | Where-Object { Test-NpmPublish (Get-Value $_ 'run') } })
    if ($publishJobs.Count -ne 1) {
      $f.Add("publish-job: expected one job that runs npm publish, found $($publishJobs.Count)")
      return $f
    }
    foreach ($other in @($jobs.Keys | Where-Object { $_ -ne $publishJobs[0] })) {
      $permissions = Get-Value $jobs[$other] 'permissions'
      if ($null -ne $permissions -and ($permissions -isnot [System.Collections.IDictionary] -or $permissions.Contains('id-token'))) {
        $f.Add("id-token: job $other must not get id-token or write-all")
      }
    }

    $job = $jobs[$publishJobs[0]]
    if ((Get-Value $job 'permissions', 'id-token') -ne 'write') { $f.Add('id-token: the publish job lacks id-token: write') }
    if ((Get-Value $job 'if') -notmatch "^github\.event\.inputs\.confirm\s*==\s*'publish'$") { $f.Add('confirm: the publish job does not require confirm == publish') }
    if ((Get-Value $job 'runs-on') -ne 'ubuntu-latest') { $f.Add('runner: trusted publishing needs the GitHub-hosted ubuntu-latest runner') }

    $steps = @(Get-Value $job 'steps')
    $nodeVersions = @($steps | ForEach-Object { Get-Value $_ 'with', 'node-version' } | Where-Object { $null -ne $_ })
    if ($nodeVersions.Count -eq 0 -or @($nodeVersions | Where-Object { $_ -notmatch '^v?26(\.\d+){0,2}$' }).Count -gt 0) {
      $f.Add("node-version: the publish job must set Node.js 26, found [$($nodeVersions -join ', ')]")
    }

    $decision = $steps | Where-Object {
      $run = [string](Get-Value $_ 'run')
      (Get-Value $_ 'id') -and (Get-Value $_ 'env', 'BRAID_RELEASE') -match '^\$\{\{\s*vars\.BRAID_RELEASE\s*\}\}$' -and
      $run -match '\$private\s*=\s*\$pkg\.private\s*-eq\s*\$true\b' -and
      $run -match '\$allowed\s*=\s*\$env:BRAID_RELEASE\s*-eq\s*[''"]enabled[''"]' -and
      $run -match '\$enabled\s*=\s*\(\s*-not\s+\$private\s*\)\s*-and\s+\$allowed\b' -and
      $run -match 'enabled=' -and $run -match '\$env:GITHUB_OUTPUT\b'
    } | Select-Object -First 1
    $publish = $steps | Where-Object { Test-NpmPublish (Get-Value $_ 'run') } | Select-Object -First 1
    if ($null -eq $decision) {
      $f.Add('publish-condition: no step with an id sets enabled from private not true AND vars.BRAID_RELEASE == enabled')
    } elseif ((Get-Value $publish 'if') -notmatch ('^steps\.' + [regex]::Escape($decision.id) + "\.outputs\.enabled\s*==\s*'true'$")) {
      $f.Add("publish-condition: npm publish is not limited to steps.$($decision.id).outputs.enabled == 'true'")
    }

    $run = [string](Get-Value $publish 'run')
    $invoke = [regex]::Match($run, '&\s+npm\s+@publishArgs\b|(?m)^\s*npm\s+publish\b')
    $gate = [regex]::Match($run, '(?s)\$npmOk\s*=\s*\(\s*\$npmMajor\s+-gt\s+11\s*\)\s*-or\s*\(\s*\$npmMajor\s+-eq\s+11\s+-and\s+\$npmMinor\s+-gt\s+5\s*\)\s*-or\s*\(\s*\$npmMajor\s+-eq\s+11\s+-and\s+\$npmMinor\s+-eq\s+5\s+-and\s+\$npmPatch\s+-ge\s+1\s*\).*?if\s*\(\s*-not\s+\$npmOk\s*\).*?11\.5\.1.*?exit\s+1')
    if (-not $gate.Success -or $gate.Index -gt $invoke.Index) { $f.Add('npm-gate: the publish step must exit before npm publish when npm is older than 11.5.1') }
    $publishArgs = [regex]::Match($run, '(?s)\$publishArgs\s*=\s*@\(\s*([''"])publish\1\s*,\s*([''"])--ignore-scripts\2\s*,\s*\$tarballs\[0\]\.FullName\s*\)')
    if ($run -notmatch 'Get-ChildItem\s+-LiteralPath\s+artifacts/package\s+-Filter\s+\*\.tgz' -or $run -notmatch '\$tarballs\.Count\s*-ne\s*1' -or
      -not $publishArgs.Success -or $publishArgs.Index -gt $invoke.Index) {
      $f.Add('tarball: npm publish must run --ignore-scripts on the job''s single artifacts/package tarball')
    }
    return $f
  }

  $script:LiveText = [System.IO.File]::ReadAllText($script:WorkflowPath).Replace("`r`n", "`n")

  # Writes release.yml with each Old replaced by New (each Old must occur once,
  # or everywhere with All) and returns the copy's path.
  function New-EditedCopy([object[]]$Edits) {
    $text = $script:LiveText
    foreach ($edit in $Edits) {
      $count = ([regex]::Matches($text, [regex]::Escape($edit.Old))).Count
      if ($count -eq 0 -or ($count -gt 1 -and -not $edit['All'])) { throw "edit '$($edit.Old)' matched $count times" }
      $text = $text.Replace($edit.Old, $edit.New)
    }
    $text | Should -Not -Be $script:LiveText
    $path = Join-Path $TestDrive "$([guid]::NewGuid().ToString('n')).yml"
    [System.IO.File]::WriteAllText($path, $text)
    return $path
  }
}

Describe 'release.yml trusted publishing' {
  It 'passes on the live workflow' {
    Get-ReleaseFindings $script:WorkflowPath | Should -BeNullOrEmpty
  }

  It 'keeps npm publish only in release.yml' {
    $publishing = @(Get-ChildItem -LiteralPath (Join-Path $script:RepoRoot '.github/workflows') -File |
        Where-Object { $_.Name -match '\.ya?ml$' -and (Test-NpmPublish ([System.IO.File]::ReadAllText($_.FullName))) } |
        ForEach-Object Name)
    $publishing | Should -Be @('release.yml')
  }

  It 'fails when <Name>' -ForEach @(
    @{ Name = 'id-token is removed'; Code = 'id-token'; Edits = @(@{ Old = "      id-token: write`n"; New = '' }) }
    @{ Name = 'id-token is commented out'; Code = 'id-token'; Edits = @(@{ Old = '      id-token: write'; New = '      # id-token: write' }) }
    @{ Name = 'id-token moves to the workflow level'; Code = 'id-token'; Edits = @(
        @{ Old = "      id-token: write`n"; New = '' }
        @{ Old = "permissions:`n  contents: read`n`njobs:"; New = "permissions:`n  contents: read`n  id-token: write`n`njobs:" }) }
    @{ Name = 'another job gets id-token'; Code = 'id-token'; Edits = @(@{ Old = "jobs:`n"; New = "jobs:`n  other:`n    runs-on: ubuntu-latest`n    permissions:`n      id-token: write`n    steps:`n      - run: echo other`n" }) }
    @{ Name = 'the job names NPM_TOKEN'; Code = 'token'; Edits = @(@{ Old = "    runs-on: ubuntu-latest`n"; New = "    runs-on: ubuntu-latest`n    env:`n      NPM_TOKEN: example`n" }) }
    @{ Name = 'the job names NODE_AUTH_TOKEN'; Code = 'token'; Edits = @(@{ Old = "    runs-on: ubuntu-latest`n"; New = "    runs-on: ubuntu-latest`n    env:`n      NODE_AUTH_TOKEN: example`n" }) }
    @{ Name = 'a push trigger is added'; Code = 'trigger'; Edits = @(@{ Old = "on:`n  workflow_dispatch:"; New = "on:`n  push:`n    branches:`n      - main`n  workflow_dispatch:" }) }
    @{ Name = 'dispatch becomes workflow_call'; Code = 'trigger'; Edits = @(@{ Old = 'workflow_dispatch:'; New = 'workflow_call:' }) }
    @{ Name = 'confirm is ship'; Code = 'confirm'; Edits = @(@{ Old = "confirm == 'publish'"; New = "confirm == 'ship'" }) }
    @{ Name = 'the job runs self-hosted'; Code = 'runner'; Edits = @(@{ Old = 'runs-on: ubuntu-latest'; New = 'runs-on: self-hosted' }) }
    @{ Name = 'Node.js is 24'; Code = 'node-version'; Edits = @(@{ Old = 'node-version: "26"'; New = 'node-version: "24"' }) }
    @{ Name = 'the npm gate accepts 11.5.0'; Code = 'npm-gate'; Edits = @(@{ Old = '$npmPatch -ge 1'; New = '$npmPatch -ge 0' }) }
    @{ Name = 'the npm gate is removed'; Code = 'npm-gate'; Edits = @(@{ Old = "          if (-not `$npmOk) {`n            Write-Error `"npm `$npmVersionText is below the trusted-publishing requirement 11.5.1.`"`n            exit 1`n          }`n"; New = '' }) }
    @{ Name = 'BRAID_RELEASE is renamed'; Code = 'publish-condition'; Edits = @(@{ Old = 'BRAID_RELEASE'; New = 'AGENTO_RELEASE'; All = $true }) }
    @{ Name = 'the condition uses -or'; Code = 'publish-condition'; Edits = @(@{ Old = '(-not $private) -and $allowed'; New = '(-not $private) -or $allowed' }) }
    @{ Name = 'npm publish is unconditional'; Code = 'publish-condition'; Edits = @(@{ Old = "        if: steps.publication.outputs.enabled == 'true'`n"; New = '' }) }
    @{ Name = 'npm publish gets no tarball'; Code = 'tarball'; Edits = @(@{ Old = "'--ignore-scripts', `$tarballs[0].FullName"; New = "'--ignore-scripts'" }) }
    @{ Name = 'a second job runs npm publish'; Code = 'publish-job'; Edits = @(@{ Old = "jobs:`n"; New = "jobs:`n  other:`n    runs-on: ubuntu-latest`n    steps:`n      - run: npm publish`n" }) }
  ) {
    $findings = @(Get-ReleaseFindings (New-EditedCopy $Edits))
    $findings | Where-Object { $_.StartsWith("${Code}:") } | Should -Not -BeNullOrEmpty -Because ($findings -join '; ')
  }

  It 'still passes with node-version <Value>' -ForEach @(
    @{ Value = '"26.13.0"' }
    @{ Value = '26' }
  ) {
    Get-ReleaseFindings (New-EditedCopy @(@{ Old = 'node-version: "26"'; New = "node-version: $Value" })) | Should -BeNullOrEmpty
  }

  It 'throws when the workflow is <Name>' -ForEach @(
    @{ Name = 'missing'; Text = $null }
    @{ Name = 'empty'; Text = '' }
    @{ Name = 'without jobs'; Text = "name: Release`non:`n  workflow_dispatch:`n" }
    @{ Name = 'tab-indented'; Text = "jobs:`n`trelease:`n" }
    @{ Name = 'in flow style'; Text = "jobs: { release: {} }`n" }
  ) {
    $path = Join-Path $TestDrive "$([guid]::NewGuid().ToString('n')).yml"
    if ($null -ne $Text) { [System.IO.File]::WriteAllText($path, $Text) }
    { Get-ReleaseFindings $path } | Should -Throw
  }
}
