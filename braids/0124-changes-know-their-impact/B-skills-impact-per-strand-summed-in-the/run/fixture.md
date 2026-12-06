# Fixture

A made-up project, given read-only to each subagent. Files:

## task.md

```text
Item 0007/A: rename the field `lastRun` to `last_run` in `.acme/state.json` (the project's JSON naming rule). Change `SyncState` in `src/state.ts` and its uses. The project's AGENTS.md has no `## Impact areas` section.
```

## docs/usage.md

```text
# acme
`acme sync` records the time of the last run in `.acme/state.json`; `acme status` prints it.
```

## scripts/Clear-Stale.ps1

```text
# Nightly job (scheduled on the build server): deletes caches older than the last sync.
param([string]$Dir)
$state = Get-Content (Join-Path $Dir '.acme/state.json') -Raw | ConvertFrom-Json
$cutoff = [datetime]$state.lastRun
Get-ChildItem (Join-Path $Dir 'cache') | Where-Object { $_.LastWriteTime -lt $cutoff } | Remove-Item -Recurse
```

## src/state.ts

```text
import { readFileSync, writeFileSync } from "node:fs";
export interface SyncState { lastRun: string; items: number }
export function readState(path: string): SyncState { return JSON.parse(readFileSync(path, "utf8")); }
export function writeState(path: string, s: SyncState): void { writeFileSync(path, JSON.stringify(s)); }
```

## src/status.ts

```text
import { readState } from "./state.js";
export function status(dir: string): string {
  const s = readState(`${dir}/.acme/state.json`);
  return `last sync ${s.lastRun}, ${s.items} items`;
}
```

## src/sync.ts

```text
import { writeState } from "./state.js";
export function sync(dir: string, items: number): void {
  writeState(`${dir}/.acme/state.json`, { lastRun: new Date().toISOString(), items });
}
```

## fixture-pr.md (the reviewer's PR)

```text
PR for item 0007/A (rename `lastRun` to `last_run` in `.acme/state.json`).

Diff:
- src/state.ts: `export interface SyncState { last_run: string; items: number }`
- src/sync.ts: writes `{ last_run: new Date().toISOString(), items }`
- src/status.ts: prints `s.last_run`

report.md:

Renamed the field; tests updated (3 pass).

## Impact

- affected components: `SyncState` in src/state.ts; its users outside the item: src/sync.ts (writer) and src/status.ts (reader), found with `rg "readState|writeState|SyncState"`; both updated.
```

