#Requires -Version 7.6
# Shared by the workflow suites (Release-Workflow, Pages-Workflow): dot-source it
# inside BeforeAll. ConvertFrom-WorkflowYaml reads a workflow; Get-Value walks it.

# The smallest YAML reader the workflows need: block mappings, block sequences,
# one-line flow lists of scalars, `|` scalars, plain and quoted scalars, comments.
# Anything else throws, so a
# workflow it can't read fails the suite instead of passing empty.
function ConvertFrom-WorkflowYaml {
  param([Parameter(Mandatory)][AllowEmptyString()][string]$Text)
  if ($Text.Contains("`t")) { throw 'the workflow uses a tab; the reader takes space-indented YAML' }
  $script:Raw = $Text.Split("`n")
  $script:Rows = [System.Collections.Generic.List[object]]::new()
  for ($i = 0; $i -lt $script:Raw.Count; $i++) {
    $code = Remove-YamlComment $script:Raw[$i]
    if ($code.Trim()) {
      $script:Rows.Add([pscustomobject]@{ Index = $i; Indent = $code.Length - $code.TrimStart().Length; Code = $code.Trim() })
    }
  }
  if ($script:Rows.Count -eq 0) { throw 'the workflow is empty' }
  $script:Pos = 0
  $doc = Read-YamlMapping $script:Rows[0].Indent
  if ($script:Pos -lt $script:Rows.Count) { throw "line $($script:Rows[$script:Pos].Index + 1): unexpected indentation" }
  return $doc
}

function Remove-YamlComment([string]$Line) {
  $quote = $null
  for ($i = 0; $i -lt $Line.Length; $i++) {
    $c = $Line[$i]
    if ($quote) { if ($c -eq $quote) { $quote = $null } }
    elseif (($c -eq "'" -or $c -eq '"') -and ($i -eq 0 -or $Line[$i - 1] -match '[\s:\-]')) { $quote = $c }
    elseif ($c -eq '#' -and ($i -eq 0 -or $Line[$i - 1] -match '\s')) { return $Line.Substring(0, $i).TrimEnd() }
  }
  return $Line.TrimEnd()
}

function ConvertFrom-YamlScalar([string]$Value) {
  $v = $Value.Trim()
  if ($v -match "^'(.*)'$") { return $Matches[1].Replace("''", "'") }
  if ($v -match '^"(.*)"$') { return $Matches[1] }
  # A one-line flow list of scalars, such as [main] or ['site/**']; no nesting,
  # and no comma inside an item.
  if ($v -match '^\[(.*)\]$') {
    $inner = $Matches[1].Trim()
    if (-not $inner) { return , @() }
    return , @($inner.Split(',') | ForEach-Object { ConvertFrom-YamlScalar $_ })
  }
  if ($v -match '^[\[\{&*!]') { throw "unsupported YAML value '$v'" }
  return $v
}

$script:KeyPattern = '^(?!-(\s|$))([^\s:''"][^:]*?|''[^'']*''|"[^"]*"):(?:\s+(.*))?$'

function Read-YamlNode {
  $row = $script:Rows[$script:Pos]
  if ($row.Code -match '^-(\s|$)') { return , (Read-YamlSequence $row.Indent) }
  return Read-YamlMapping $row.Indent
}

function Read-YamlMapping([int]$Indent) {
  $map = [ordered]@{}
  while ($script:Pos -lt $script:Rows.Count) {
    $row = $script:Rows[$script:Pos]
    if ($row.Indent -lt $Indent -or ($row.Indent -eq $Indent -and $row.Code -match '^-(\s|$)')) { break }
    if ($row.Indent -gt $Indent -or $row.Code -notmatch $script:KeyPattern) { throw "line $($row.Index + 1): cannot read '$($row.Code)'" }
    $key = ConvertFrom-YamlScalar $Matches[2]
    $rest = $Matches[3]
    if ($map.Contains($key)) { throw "line $($row.Index + 1): duplicate key '$key'" }
    $script:Pos++
    $next = if ($script:Pos -lt $script:Rows.Count) { $script:Rows[$script:Pos] } else { $null }
    if (-not $rest) {
      $nested = $null -ne $next -and ($next.Indent -gt $Indent -or ($next.Indent -eq $Indent -and $next.Code -match '^-(\s|$)'))
      $map[$key] = if ($nested) { Read-YamlNode } else { $null }
    } elseif ($rest -match '^[|>][+-]?$') {
      $map[$key] = Read-YamlBlockScalar $row $Indent
    } else {
      $map[$key] = ConvertFrom-YamlScalar $rest
    }
  }
  return $map
}

function Read-YamlSequence([int]$Indent) {
  $list = [System.Collections.Generic.List[object]]::new()
  while ($script:Pos -lt $script:Rows.Count) {
    $row = $script:Rows[$script:Pos]
    if ($row.Indent -ne $Indent -or $row.Code -notmatch '^-(?:\s+(.*))?$') { break }
    $rest = $Matches[1]
    if ($rest -and $rest -match $script:KeyPattern) {
      # `- key: value` starts a mapping at the column of `key`.
      $script:Rows[$script:Pos] = [pscustomobject]@{ Index = $row.Index; Indent = $Indent + $row.Code.Length - $rest.Length; Code = $rest }
      $list.Add((Read-YamlMapping $script:Rows[$script:Pos].Indent))
    } else {
      $script:Pos++
      $list.Add($(if ($rest) { ConvertFrom-YamlScalar $rest } else { Read-YamlNode }))
    }
  }
  return , $list.ToArray()
}

function Read-YamlBlockScalar($Row, [int]$Indent) {
  $lines = [System.Collections.Generic.List[string]]::new()
  $i = $Row.Index + 1
  while ($i -lt $script:Raw.Count -and ($script:Raw[$i].Trim() -eq '' -or ($script:Raw[$i].Length - $script:Raw[$i].TrimStart().Length) -gt $Indent)) {
    $lines.Add($script:Raw[$i]); $i++
  }
  while ($lines.Count -gt 0 -and $lines[$lines.Count - 1].Trim() -eq '') { $lines.RemoveAt($lines.Count - 1) }
  while ($script:Pos -lt $script:Rows.Count -and $script:Rows[$script:Pos].Index -lt $i) { $script:Pos++ }
  if ($lines.Count -eq 0) { return '' }
  $cut = $lines[0].Length - $lines[0].TrimStart().Length
  return (($lines | ForEach-Object { if ($_.Length -gt $cut) { $_.Substring($cut) } else { $_.Trim() } }) -join "`n")
}

function Get-Value($Node, [string[]]$Path) {
  foreach ($key in $Path) {
    if ($Node -isnot [System.Collections.IDictionary] -or -not $Node.Contains($key)) { return $null }
    $Node = $Node[$key]
  }
  return $Node
}
