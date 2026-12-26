#Requires -Version 7.6
# scripts/Wait-WindowsParts.ps1, the end of CI's `verify (windows-latest)` job: green only when the other parts of the
# split Windows run succeeded and ran their tests. The jobs come from a stand-in instead of the Actions API.

BeforeAll {
  $script:Script = (Resolve-Path (Join-Path $PSScriptRoot '../../scripts/Wait-WindowsParts.ps1')).Path

  function New-Part {
    param([int]$Number, [string]$Status = 'completed', [string]$Conclusion = 'success', [string]$Verify = 'success')
    [pscustomobject]@{
      name       = "verify windows part $Number of 3"
      status     = $Status
      conclusion = $Conclusion
      steps      = @([pscustomobject]@{ name = 'Checkout'; conclusion = 'success' }, [pscustomobject]@{ name = 'Verify'; conclusion = $Verify })
    }
  }

  # One run of the script; $Reads is one entry per read of the jobs (the last repeats), a string is an error.
  function Invoke-Wait {
    param([object[]]$Reads, [double]$TimeoutMinutes = 1)
    $state = @{ Count = 0; Reads = $Reads }
    $get = {
      $read = $state.Reads[[Math]::Min($state.Count, $state.Reads.Count - 1)]
      $state.Count++
      if ($read -is [string]) { throw $read }
      $read
    }.GetNewClosure()
    $output = & $script:Script -Parts 3 -TimeoutMinutes $TimeoutMinutes -PollSeconds 0 -GetJobs $get 6>&1
    return [pscustomobject]@{ Code = $LASTEXITCODE; Text = ($output -join "`n"); Reads = $state.Count }
  }
}

Describe 'Wait-WindowsParts.ps1' {
  It 'is green when both other parts succeeded with their tests run' {
    $run = Invoke-Wait @(, @((New-Part 2), (New-Part 3)))
    $run.Code | Should -Be 0 -Because $run.Text
  }

  It 'is red when a part ended <Conclusion>' -ForEach @(
    @{ Conclusion = 'failure' }
    @{ Conclusion = 'cancelled' }
    @{ Conclusion = 'skipped' }
    @{ Conclusion = 'timed_out' }
  ) {
    $run = Invoke-Wait @(, @((New-Part 2), (New-Part 3 -Conclusion $Conclusion)))
    $run.Code | Should -Be 1
    $run.Text | Should -Match "part 3 of 3 ended $Conclusion"
  }

  It 'is red when a part succeeded without running its tests (<Verify>)' -ForEach @(
    @{ Verify = 'skipped' }
    @{ Verify = 'failure' }
  ) {
    $run = Invoke-Wait @(, @((New-Part 2 -Verify $Verify), (New-Part 3)))
    $run.Code | Should -Be 1
    $run.Text | Should -Match 'part 2 of 3 succeeded without running its tests'
  }

  It 'passes once a queued part has succeeded' {
    $run = Invoke-Wait @(
      @((New-Part 2 -Status 'queued' -Conclusion $null), (New-Part 3)),
      @((New-Part 2), (New-Part 3))
    )
    $run.Code | Should -Be 0 -Because $run.Text
    $run.Reads | Should -Be 2
  }

  It 'is red at the limit for a part that <Case>' -ForEach @(
    @{ Case = 'is missing'; Jobs = 'missing' }
    @{ Case = 'still runs'; Jobs = 'running' }
  ) {
    $list = if ($Jobs -eq 'missing') { @((New-Part 2)) } else { @((New-Part 2), (New-Part 3 -Status 'in_progress' -Conclusion $null)) }
    $run = Invoke-Wait @(, $list) -TimeoutMinutes 0
    $run.Code | Should -Be 1
    $run.Text | Should -Match 'not finished'
  }

  It 'reads again after a failed read' {
    $run = Invoke-Wait @('boom', @((New-Part 2), (New-Part 3)))
    $run.Code | Should -Be 0 -Because $run.Text
  }

  It 'is red when the jobs cannot be read 5 times in a row' {
    $run = Invoke-Wait @('boom')
    $run.Code | Should -Be 1
    $run.Reads | Should -Be 5
  }
}
