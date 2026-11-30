#Requires -Version 7.6
# Guards .github/workflows/pages.yml: a manual dispatch as the only trigger, the
# workflow-level permissions contents: read, pages: write and id-token: write and
# nothing more (no job-level permissions), site as the only uploaded path, a deploy
# step, and every action pinned to a full commit SHA.
# Reads the workflow and edited copies under TestDrive; never dispatches or edits it.

BeforeAll {
  $script:RepoRoot = (Resolve-Path (Join-Path $PSScriptRoot '../..')).Path
  $script:WorkflowPath = Join-Path $script:RepoRoot '.github/workflows/pages.yml'

  . (Join-Path $PSScriptRoot 'WorkflowYaml.ps1')

  # Returns one "<code>: <detail>" line per broken property; throws when the
  # file is missing or unreadable.
  function Get-PagesFindings([string]$Path) {
    if (-not (Test-Path -LiteralPath $Path -PathType Leaf)) { throw "missing $Path" }
    $doc = ConvertFrom-WorkflowYaml ([System.IO.File]::ReadAllText($Path).Replace("`r`n", "`n"))
    $jobs = Get-Value $doc 'jobs'
    if ($jobs -isnot [System.Collections.IDictionary] -or $jobs.Count -eq 0) { throw "$Path has no jobs" }
    $f = [System.Collections.Generic.List[string]]::new()

    $on = Get-Value $doc 'on'
    if ($on -isnot [System.Collections.IDictionary] -or @($on.Keys) -join ',' -ne 'workflow_dispatch') {
      $f.Add("trigger: expected workflow_dispatch only")
    }

    $expected = 'contents=read,id-token=write,pages=write'
    $permissions = Get-Value $doc 'permissions'
    $actual = if ($permissions -is [System.Collections.IDictionary]) { (@($permissions.Keys | Sort-Object) | ForEach-Object { "$_=$($permissions[$_])" }) -join ',' } else { "$permissions" }
    if ($actual -ne $expected) { $f.Add("permissions: expected $expected, found $actual") }

    $steps = @()
    foreach ($name in $jobs.Keys) {
      if ($jobs[$name].Contains('permissions')) { $f.Add("permissions: job $name sets its own") }
      $steps += @(Get-Value $jobs[$name] 'steps')
    }
    $uses = @($steps | ForEach-Object { Get-Value $_ 'uses' } | Where-Object { $_ })

    $uploads = @($steps | Where-Object { (Get-Value $_ 'uses') -match '^actions/upload-pages-artifact@' })
    $paths = @($uploads | ForEach-Object { Get-Value $_ 'with', 'path' })
    if ($uploads.Count -ne 1 -or $paths.Count -ne 1 -or $paths[0] -ne 'site') {
      $f.Add("artifact: expected one upload-pages-artifact step with path site, found '$($paths -join "', '")'")
    }
    if (@($uses | Where-Object { $_ -match '^actions/upload-artifact@' }).Count -gt 0) { $f.Add('artifact: a second artifact upload') }
    if (@($uses | Where-Object { $_ -match '^actions/deploy-pages@' }).Count -ne 1) { $f.Add('deploy: expected one deploy-pages step') }

    foreach ($use in $uses) {
      if ($use -notmatch '^[\w.-]+/[\w./-]+@[0-9a-f]{40}$') { $f.Add("pin: $use is not pinned to a commit SHA") }
    }
    return $f
  }

  $script:LiveText = [System.IO.File]::ReadAllText($script:WorkflowPath).Replace("`r`n", "`n")

  function New-EditedCopy([string]$Old, [string]$New) {
    $count = ([regex]::Matches($script:LiveText, [regex]::Escape($Old))).Count
    if ($count -ne 1) { throw "edit '$Old' matched $count times" }
    $path = Join-Path $TestDrive "$([guid]::NewGuid().ToString('n')).yml"
    [System.IO.File]::WriteAllText($path, $script:LiveText.Replace($Old, $New))
    return $path
  }
}

Describe 'pages.yml' {
  It 'passes on the live workflow' {
    Get-PagesFindings $script:WorkflowPath | Should -BeNullOrEmpty
  }

  It 'fails when <Name>' -ForEach @(
    @{ Name = 'a push trigger is added'; Code = 'trigger'; Old = "on:`n  workflow_dispatch:`n"; New = "on:`n  workflow_dispatch:`n  push:`n    branches:`n      - main`n" }
    @{ Name = 'dispatch becomes workflow_call'; Code = 'trigger'; Old = "on:`n  workflow_dispatch:"; New = "on:`n  workflow_call:" }
    @{ Name = 'contents becomes write'; Code = 'permissions'; Old = '  contents: read'; New = '  contents: write' }
    @{ Name = 'id-token is removed'; Code = 'permissions'; Old = "  id-token: write`n"; New = '' }
    @{ Name = 'actions: write is added'; Code = 'permissions'; Old = "  pages: write`n"; New = "  pages: write`n  actions: write`n" }
    @{ Name = 'the job sets permissions'; Code = 'permissions'; Old = "    runs-on: ubuntu-latest`n"; New = "    runs-on: ubuntu-latest`n    permissions:`n      contents: write`n" }
    @{ Name = 'the path is the repository'; Code = 'artifact'; Old = 'path: site'; New = 'path: .' }
    @{ Name = 'the path is site/fonts'; Code = 'artifact'; Old = 'path: site'; New = 'path: site/fonts' }
    @{ Name = 'the deploy step is removed'; Code = 'deploy'; Old = 'uses: actions/deploy-pages@'; New = 'uses: actions/other@' }
    @{ Name = 'deploy-pages is on a tag'; Code = 'pin'; Old = 'deploy-pages@368f82528645a54fb793d4d04e342629a3f51346'; New = 'deploy-pages@v5' }
    @{ Name = 'checkout is on a short SHA'; Code = 'pin'; Old = 'checkout@3d3c42e5aac5ba805825da76410c181273ba90b1'; New = 'checkout@3d3c42e' }
  ) {
    $findings = @(Get-PagesFindings (New-EditedCopy $Old $New))
    $findings | Where-Object { $_.StartsWith("${Code}:") } | Should -Not -BeNullOrEmpty -Because ($findings -join '; ')
  }

  It 'throws when the workflow is <Name>' -ForEach @(
    @{ Name = 'missing'; Text = $null }
    @{ Name = 'without jobs'; Text = "name: Pages`non:`n  workflow_dispatch:`n" }
  ) {
    $path = Join-Path $TestDrive "$([guid]::NewGuid().ToString('n')).yml"
    if ($null -ne $Text) { [System.IO.File]::WriteAllText($path, $Text) }
    { Get-PagesFindings $path } | Should -Throw
  }
}
