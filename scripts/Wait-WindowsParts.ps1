# The end of CI's job `verify (windows-latest)` (.github/workflows/ci.yml): the other parts of the split Windows run,
# `verify windows part <k> of <n>`, must each have succeeded with their `Verify` step run, else exit 1. A part that
# skipped its tests (its fast path differed from ours) counts as failed. Only this run attempt's jobs are read, so no
# older run of the same commit can answer; after "re-run failed jobs" the attempt lists the carried-over parts too.
# A part still queued or running, or not listed, is waited for at most -TimeoutMinutes, then red. Jobs that cannot be
# read are tried again, and are red after 5 failures in a row or at the limit: nothing unknown is green.
#Requires -Version 7.6
[CmdletBinding()]
param(
  [Parameter(Mandatory)][ValidateRange(2, 9)][int]$Parts,
  [double]$TimeoutMinutes = 15,
  [int]$PollSeconds = 30,
  # Returns this attempt's jobs as objects with name, status, conclusion and steps; throws when they cannot be read.
  [scriptblock]$GetJobs = {
    $path = "repos/$env:GITHUB_REPOSITORY/actions/runs/$env:GITHUB_RUN_ID/attempts/$env:GITHUB_RUN_ATTEMPT/jobs?per_page=100"
    $lines = gh api $path --jq '.jobs[] | {name, status, conclusion, steps: [.steps[]? | {name, conclusion}]}'
    if ($LASTEXITCODE -ne 0) { throw "gh api failed for $path" }
    $lines | ForEach-Object { $_ | ConvertFrom-Json }
  }
)
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $false
Set-StrictMode -Version Latest

$names = 2..$Parts | ForEach-Object { "verify windows part $_ of $Parts" }
$deadline = [DateTime]::UtcNow.AddMinutes($TimeoutMinutes)
$failedReads = 0
while ($true) {
  $pending = @()
  $bad = @()
  try {
    $jobs = @(& $GetJobs)
    $failedReads = 0
    foreach ($name in $names) {
      $found = @($jobs | Where-Object { $_.name -ceq $name })
      if ($found.Count -eq 0) { $pending += "$name (not listed)"; continue }
      if ($found.Count -gt 1) { $bad += "$name is listed $($found.Count) times"; continue }
      $job = $found[0]
      if ($job.status -cne 'completed') { $pending += "$name ($($job.status))"; continue }
      if ($job.conclusion -cne 'success') { $bad += "$name ended $($job.conclusion)"; continue }
      $ran = @($job.steps | Where-Object { $_.name -ceq 'Verify' -and $_.conclusion -ceq 'success' })
      if ($ran.Count -ne 1) { $bad += "$name succeeded without running its tests" }
    }
  }
  catch {
    $failedReads++
    Write-Host "could not read the jobs ($failedReads): $($_.Exception.Message)"
    $pending = @('the jobs could not be read')
    if ($failedReads -ge 5) { $bad += 'the jobs could not be read 5 times in a row' }
  }
  if ($bad) {
    Write-Host "Windows parts failed: $($bad -join '; '). Re-run all jobs to run them again."
    exit 1
  }
  if (-not $pending) {
    Write-Host "Windows parts passed: $($names -join ', ')"
    exit 0
  }
  if ([DateTime]::UtcNow -ge $deadline) {
    Write-Host "Windows parts not finished after $TimeoutMinutes minutes: $($pending -join '; '). Once they pass, re-run the failed jobs."
    exit 1
  }
  Write-Host "waiting for: $($pending -join '; ')"
  Start-Sleep -Seconds $PollSeconds
}
