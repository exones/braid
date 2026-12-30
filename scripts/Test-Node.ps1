# `npm run test`: every test file under test/ (`*.test.ts`, `*.test.mjs`), or only the test files named as arguments (the
# quick gate passes the ones scripts/Select-Tests.ps1 picked) and any other argument handed to node --test. The files are
# named one by one: Node 24 takes a folder for one failing test. A named test file that doesn't exist, or a pattern that
# matches no file, stops the run.
# `--test-shard=<i>/<n>` (CI's split Windows job) runs every n-th file of the sorted list, the i-th one first. The script
# does the split itself and prints the files, so the log says what a part ran, and a part with no file fails (node exits
# 0 when it has none).
# Outside CI the run gives way to the rest of the computer: node and everything it starts have a low priority (below normal
# on Windows, nice 10 elsewhere), and node runs at most 6 test files at once, half the cores under 12. A CI runner (`CI` set)
# runs only its own tests and keeps node's default.
# Every run gets its own empty temp folder (TEMP/TMP/TMPDIR); a test that leaves a `braid-*` item in it fails the
# run (the leak check), which lists what such a folder holds, and the folder is removed. Git settings are pinned for every test (test/support/git-pin.ts).
#Requires -Version 7.6
param(
  [Parameter(ValueFromRemainingArguments)][string[]]$Files
)
$ErrorActionPreference = 'Stop'
$PSNativeCommandUseErrorActionPreference = $false
Set-StrictMode -Version Latest

# Before anything starts: a mistyped name must not run every suite. An argument is a test file or a pattern unless it is
# an option or the value of one of these, the options of Node 26 likely here that take one (`--option=value` needs no list).
$valueOptions = '-C', '-r', '--conditions', '--diagnostic-dir', '--disable-warning', '--dns-result-order', '--env-file',
  '--env-file-if-exists', '--experimental-config-file', '--experimental-loader', '--experimental-test-isolation',
  '--experimental-test-tag-filter', '--icu-data-dir', '--import', '--input-type', '--inspect-port', '--loader',
  '--localstorage-file', '--max-http-header-size', '--openssl-config', '--redirect-warnings', '--report-dir',
  '--report-directory', '--report-filename', '--report-signal', '--require', '--snapshot-blob', '--test-concurrency',
  '--test-coverage-branches', '--test-coverage-exclude', '--test-coverage-functions', '--test-coverage-include',
  '--test-coverage-lines', '--test-global-setup', '--test-isolation', '--test-name-pattern', '--test-random-seed',
  '--test-reporter', '--test-reporter-destination', '--test-rerun-failures', '--test-shard', '--test-skip-pattern',
  '--test-timeout', '--title', '--unhandled-rejections', '--v8-pool-size', '--watch-kill-signal', '--watch-path'
# A pattern is matched here, as node matches it: node exits 0 when one matches nothing, and outside Windows PowerShell
# would expand it first, `**` as one folder level. The pattern goes through the environment so nothing expands it.
$expand = @'
const fs = require('node:fs'), path = require('node:path');
const found = fs.globSync(process.env.BRAID_TEST_PATTERN, { exclude: (name) => path.basename(name) === 'node_modules' });
process.stdout.write(found.filter((file) => fs.statSync(file).isFile()).sort().join('\n'));
'@
$pass = @()
$named = $false
$previous = ''
$shard = $null
$testFiles = @()
foreach ($argument in @($Files)) {
  if ($previous -ceq '--test-shard') {
    $shard = "$argument"
    $previous = ''
    continue
  }
  if ($argument -ceq '--test-shard') {
    $previous = $argument
    continue
  }
  if ($argument -clike '--test-shard=*') {
    $shard = $argument.Substring('--test-shard='.Length)
    $previous = ''
    continue
  }
  $value = $previous -cin $valueOptions
  $previous = $argument
  if (-not $argument -or $argument.StartsWith('-') -or $value) {
    $pass += $argument
    continue
  }
  $named = $true
  if (Test-Path -LiteralPath $argument) {
    $pass += $argument
    $testFiles += $argument
    continue
  }
  if ($argument -notmatch '[*?\[\]{}]|[+@!]\(') {
    [Console]::Error.WriteLine("no such test file: $argument (nothing was run; give an option's value as --option=value)")
    exit 1
  }
  $env:BRAID_TEST_PATTERN = $argument
  $found = @(& node -e "$expand" | Where-Object { $_ })
  $env:BRAID_TEST_PATTERN = $null
  if ($LASTEXITCODE -ne 0 -or -not $found) {
    [Console]::Error.WriteLine("no test file matches: $argument (nothing was run; give an option's value as --option=value)")
    exit 1
  }
  $pass += $found
  $testFiles += $found
}
if ($previous -ceq '--test-shard') { $shard = '' }

if (-not $named) {
  $every = @(Get-ChildItem -Path test -Recurse -File -ErrorAction SilentlyContinue |
      Where-Object { $_.Name -match '\.test\.(ts|mjs)$' -and $_.FullName -notmatch '[\\/]node_modules[\\/]' } |
      ForEach-Object { [System.IO.Path]::GetRelativePath($PWD.ProviderPath, $_.FullName) } | Sort-Object)
  if (-not $every) {
    [Console]::Error.WriteLine('no test file under test/ (nothing was run)')
    exit 1
  }
  $pass += $every
  $testFiles += $every
}

if ($null -ne $shard) {
  if ($shard -notmatch '^([1-9]\d{0,3})/([1-9]\d{0,3})$' -or [int]$Matches[1] -gt [int]$Matches[2]) {
    [Console]::Error.WriteLine("--test-shard needs <part>/<parts> with part from 1 to parts; got: $shard (nothing was run)")
    exit 1
  }
  $index = [int]$Matches[1]
  $total = [int]$Matches[2]
  $sorted = [string[]]@($testFiles)
  [Array]::Sort($sorted, [StringComparer]::Ordinal)
  $mine = @(for ($i = $index - 1; $i -lt $sorted.Count; $i += $total) { $sorted[$i] })
  if (-not $mine) {
    [Console]::Error.WriteLine("no test file in shard $shard of $($sorted.Count) file(s) (nothing was run)")
    exit 1
  }
  Write-Host "shard $($shard): $($mine.Count) of $($sorted.Count) test file(s)"
  $mine | ForEach-Object { Write-Host "  $($_ -replace '\\', '/')" }
  # Options keep their order; the files are replaced by the shard's.
  $pass = @($pass | Where-Object { $testFiles -cnotcontains $_ }) + $mine
}
$tempRoot = Join-Path ([System.IO.Path]::GetTempPath()) ("braid-test-run-" + [guid]::NewGuid().ToString('N').Substring(0, 12))
$null = New-Item -ItemType Directory -Path $tempRoot
$saved = @{}
foreach ($name in 'TEMP', 'TMP', 'TMPDIR') {
  $saved[$name] = [Environment]::GetEnvironmentVariable($name)
  [Environment]::SetEnvironmentVariable($name, $tempRoot)
}

$env:BRAID_TEST_LEAK_CHECK = '1'
# Each test gets 15 minutes (the slowest tests take a few minutes on a machine that runs ten gates at once, seconds on an idle one): a hung test then fails the gate by its name
# instead of leaving it silent until someone stops it. BRAID_TEST_TIMEOUT_MS changes the limit.
# --test-force-exit ends a file's process once its tests are done, since a hung test's open handle would keep it alive (0157). Not on Node.js 24: there it
# exits before the file's last results are written, and the run is green with tests missing (nodejs/node#64833 and #67149). So on 24 a file that
# doesn't end by itself can hang the run: CI's job time limit ends it (.github/workflows/ci.yml); outside CI, whoever runs it.
$arguments = @('--test', '--test-reporter', 'spec', "--test-timeout=$(if ($env:BRAID_TEST_TIMEOUT_MS) { $env:BRAID_TEST_TIMEOUT_MS } else { 900000 })")
if ("$(& node --version)" -notmatch '^v24\.') {
  $arguments += '--test-force-exit'
}
if (-not $env:CI) {
  $cap = [Math]::Max(1, [Math]::Min(6, [int][Math]::Floor([Environment]::ProcessorCount / 2)))
  $arguments += "--test-concurrency=$cap"
}
# Options (`--test-name-pattern x`) pass through; with no test file or folder among the arguments, every suite runs.
$arguments += $pass
$code = 0
$priority = $null
try {
  # No extra process: on Windows what node starts inherits this process's class (only ever lowered here); elsewhere
  # `nice` turns into node.
  if (-not $env:CI -and $IsWindows) {
    $own = [System.Diagnostics.Process]::GetCurrentProcess()
    if ($own.PriorityClass -in 'Normal', 'AboveNormal', 'High', 'RealTime') {
      $priority = $own.PriorityClass
      $own.PriorityClass = 'BelowNormal'
    }
  }
  if (-not $env:CI -and -not $IsWindows) {
    & nice -n 10 node @arguments
  }
  else {
    & node @arguments
  }
  $code = $LASTEXITCODE
}
finally {
  if ($null -ne $priority) {
    $own.PriorityClass = $priority
  }
  foreach ($name in $saved.Keys) {
    [Environment]::SetEnvironmentVariable($name, $saved[$name])
  }
}
$leaks = @(Get-ChildItem -LiteralPath $tempRoot -Force -Filter 'braid-*' -ErrorAction SilentlyContinue)
if ($leaks.Count -gt 0) {
  if ($code -eq 0) {
    Write-Host "leak check: the tests left $($leaks.Count) braid-* item(s) in their temp folder:"
    foreach ($leak in $leaks | Select-Object -First 20) {
      Write-Host "  $($leak.Name)"
      if ($leak.PSIsContainer) {
        # What stayed names the cause: the files and empty folders, relative to it.
        $inside = @(Get-ChildItem -LiteralPath $leak.FullName -Recurse -Force -ErrorAction SilentlyContinue |
            Where-Object { -not $_.PSIsContainer -or -not (Get-ChildItem -LiteralPath $_.FullName -Force -ErrorAction SilentlyContinue | Select-Object -First 1) } |
            ForEach-Object { [System.IO.Path]::GetRelativePath($leak.FullName, $_.FullName) -replace '\\', '/' } | Sort-Object)
        if (-not $inside) { Write-Host '    (empty)' }
        $inside | Select-Object -First 20 | ForEach-Object { Write-Host "    $_" }
        if ($inside.Count -gt 20) { Write-Host "    ... $($inside.Count - 20) more" }
      }
    }
    $code = 1
  }
  else {
    # A test that failed (a file that didn't load, too) leaves its folders behind: the failure above is the news.
    Write-Host "leak check: the failed run also left $($leaks.Count) braid-* item(s) in its temp folder"
  }
}
Remove-Item -LiteralPath $tempRoot -Recurse -Force -ErrorAction SilentlyContinue
exit $code
