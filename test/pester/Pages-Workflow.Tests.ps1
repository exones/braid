#Requires -Version 7.6
# Guards .github/workflows/pages.yml: a manual dispatch, alone or with the push
# trigger its header documents (main, site/**); the workflow-level permissions
# contents: read, pages: write and id-token: write and nothing more (no job-level
# permissions); one deploy at a time; one job of checkout, upload of site only and
# deploy, with no run: step and no reusable workflow; every action pinned to a full
# commit SHA.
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

    # workflow_dispatch alone, or with the push trigger the header documents:
    # branch main, paths site/** (flow or block lists).
    $on = Get-Value $doc 'on'
    $keys = if ($on -is [System.Collections.IDictionary]) { (@($on.Keys) | Sort-Object) -join ',' } else { "'$on' (not a mapping)" }
    if ($keys -notin 'workflow_dispatch', 'push,workflow_dispatch' -or $null -ne $on['workflow_dispatch']) {
      $f.Add("trigger: expected workflow_dispatch, optionally with the documented push, found $keys")
    } elseif ($keys -eq 'push,workflow_dispatch') {
      $push = $on['push']
      $shape = if ($push -is [System.Collections.IDictionary]) {
        (@($push.Keys) | Sort-Object | ForEach-Object { "$_=$(@($push[$_]) -join '|')" }) -join ','
      } else { "$push" }
      if ($shape -ne 'branches=main,paths=site/**') { $f.Add("trigger: push must be branches [main], paths ['site/**'], found $shape") }
    }

    $concurrency = Get-Value $doc 'concurrency'
    if (-not (Get-Value $concurrency 'group') -or (Get-Value $concurrency 'cancel-in-progress') -ne 'false') {
      $f.Add('concurrency: expected a group with cancel-in-progress false')
    }

    $expected = 'contents=read,id-token=write,pages=write'
    $permissions = Get-Value $doc 'permissions'
    $actual = if ($permissions -is [System.Collections.IDictionary]) { (@($permissions.Keys | Sort-Object) | ForEach-Object { "$_=$($permissions[$_])" }) -join ',' } else { "$permissions" }
    if ($actual -ne $expected) { $f.Add("permissions: expected $expected, found $actual") }

    # One job, no reusable workflow, no run: step (nothing writes into site/ or
    # publishes another way), and exactly checkout, upload, deploy in that order.
    if ($jobs.Count -ne 1) { $f.Add("job: expected one job, found $($jobs.Count)") }
    $steps = @()
    $uses = @()
    foreach ($name in $jobs.Keys) {
      if ($jobs[$name].Contains('permissions')) { $f.Add("permissions: job $name sets its own") }
      if ($jobs[$name].Contains('uses')) { $f.Add("job: $name calls a reusable workflow"); $uses += $jobs[$name]['uses'] }
      $steps += @(Get-Value $jobs[$name] 'steps')
    }
    foreach ($step in $steps) {
      if ($step -is [System.Collections.IDictionary] -and $step.Contains('run')) { $f.Add("run: step '$($step['name'])' runs a command") }
    }
    $stepUses = @($steps | ForEach-Object { Get-Value $_ 'uses' } | Where-Object { $_ })
    $uses += $stepUses
    $actions = ($stepUses | ForEach-Object { ($_ -split '@')[0] }) -join ','
    if ($actions -ne 'actions/checkout,actions/upload-pages-artifact,actions/deploy-pages') {
      $f.Add("steps: expected checkout, upload-pages-artifact, deploy-pages, found $actions")
    }

    $uploads = @($steps | Where-Object { (Get-Value $_ 'uses') -match '^actions/upload-pages-artifact@' })
    $with = if ($uploads.Count -eq 1) { Get-Value $uploads[0] 'with' }
    $withShape = if ($with -is [System.Collections.IDictionary]) { (@($with.Keys) | Sort-Object | ForEach-Object { "$_=$($with[$_])" }) -join ',' } else { "$with" }
    if ($uploads.Count -ne 1 -or $withShape -ne 'path=site') {
      $f.Add("artifact: expected one upload-pages-artifact step with only path: site, found $($uploads.Count) ($withShape)")
    }
    if (@($stepUses | Where-Object { $_ -match '^actions/deploy-pages@' }).Count -ne 1) { $f.Add('deploy: expected one deploy-pages step') }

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

  It 'passes with the push trigger exactly as the header documents it' {
    # The commented lines from `#   on:` to the next bare `#`, uncommented.
    $lines = $script:LiveText.Split("`n")
    $start = [array]::IndexOf($lines, '#   on:')
    $start | Should -BeGreaterThan -1
    $snippet = [System.Collections.Generic.List[string]]::new()
    for ($i = $start; $lines[$i] -ne '#'; $i++) { $snippet.Add($lines[$i].Substring(4)) }
    ($snippet -join "`n") | Should -Match 'push:'
    Get-PagesFindings (New-EditedCopy "on:`n  workflow_dispatch:`n" (($snippet -join "`n") + "`n")) | Should -BeNullOrEmpty
  }

  It 'passes with the documented push trigger in block style' {
    $push = "on:`n  workflow_dispatch:`n  push:`n    branches:`n      - main`n    paths:`n      - 'site/**'`n"
    Get-PagesFindings (New-EditedCopy "on:`n  workflow_dispatch:`n" $push) | Should -BeNullOrEmpty
  }

  It 'fails when <Name>' -ForEach @(
    @{ Name = 'push has no paths'; Code = 'trigger'; Old = "on:`n  workflow_dispatch:`n"; New = "on:`n  workflow_dispatch:`n  push:`n    branches:`n      - main`n" }
    @{ Name = 'push is on another branch'; Code = 'trigger'; Old = "on:`n  workflow_dispatch:`n"; New = "on:`n  workflow_dispatch:`n  push:`n    branches: [dev]`n    paths: ['site/**']`n" }
    @{ Name = 'push takes other paths'; Code = 'trigger'; Old = "on:`n  workflow_dispatch:`n"; New = "on:`n  workflow_dispatch:`n  push:`n    branches: [main]`n    paths: ['**']`n" }
    @{ Name = 'push adds tags'; Code = 'trigger'; Old = "on:`n  workflow_dispatch:`n"; New = "on:`n  workflow_dispatch:`n  push:`n    branches: [main]`n    paths: ['site/**']`n    tags: ['v*']`n" }
    @{ Name = 'push replaces the dispatch'; Code = 'trigger'; Old = "on:`n  workflow_dispatch:`n"; New = "on:`n  push:`n    branches: [main]`n    paths: ['site/**']`n" }
    @{ Name = 'pull_request is added'; Code = 'trigger'; Old = "on:`n  workflow_dispatch:`n"; New = "on:`n  workflow_dispatch:`n  pull_request:`n" }
    @{ Name = 'dispatch becomes workflow_call'; Code = 'trigger'; Old = "on:`n  workflow_dispatch:"; New = "on:`n  workflow_call:" }
    @{ Name = 'concurrency is removed'; Code = 'concurrency'; Old = "concurrency:`n  group: pages`n  cancel-in-progress: false`n"; New = '' }
    @{ Name = 'a new run cancels the one in progress'; Code = 'concurrency'; Old = 'cancel-in-progress: false'; New = 'cancel-in-progress: true' }
    @{ Name = 'a job calls a reusable workflow'; Code = 'job'; Old = "jobs:`n"; New = "jobs:`n  other:`n    uses: owner/repo/.github/workflows/x.yml@main`n" }
    @{ Name = 'a step runs a command before the upload'; Code = 'run'; Old = "      - name: Upload site`n"; New = "      - name: Copy docs`n        run: cp -r docs site/`n`n      - name: Upload site`n" }
    @{ Name = 'a third-party publisher is added'; Code = 'steps'; Old = "      - name: Upload site`n"; New = "      - name: Publish`n        uses: owner/publish@0123456789abcdef0123456789abcdef01234567`n        with:`n          publish_dir: .`n`n      - name: Upload site`n" }
    @{ Name = 'a second upload step is added'; Code = 'artifact'; Old = "      - name: Deploy to GitHub Pages`n"; New = "      - name: Upload again`n        uses: actions/upload-pages-artifact@fc324d3547104276b827a68afc52ff2a11cc49c9`n        with:`n          path: site`n`n      - name: Deploy to GitHub Pages`n" }
    @{ Name = 'hidden files are included'; Code = 'artifact'; Old = "          path: site`n"; New = "          path: site`n          include-hidden-files: true`n" }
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
