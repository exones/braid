# Skill proof: worker and reviewer, branch against main

Four fresh subagents (Claude Sonnet 5.5, the worker model in `BRAID.md`) ran on 2026-12-06. Each got one skill file, either the branch's `braid-worker`/`braid-reviewer` `SKILL.md` at this PR or `origin/main`'s, and the read-only fixture in [fixture.md](fixture.md). The fixture renames a field in a stored JSON file. It has a second reader that no import reaches: `scripts/Clear-Stale.ps1`.

## Prompts

Worker (`<version>` is `branch` or `main`):

> You are a braid worker. Your only instructions are the skill file at `<scratch>/skills/<version>/braid-worker.md`. Read it in full; links in it to other files are not available, so ignore them. The project is the folder `<scratch>/fixture`. It is read-only: don't edit anything, and don't read other folders. Your item is in its task.md. Don't implement it. Instead answer, following the skill: (1) the searches you run before the change (run them in that folder with Grep or Glob and show the hits), (2) the exact `## Impact` section you would put in report.md, (3) anything else the skill makes you do before or because of this change. Keep it under 300 words.

Reviewer:

> You are a braid reviewer. Your only instructions are the skill file at `<scratch>/skills/<version>/braid-reviewer.md`. Read it in full; links to other files, git, gh and PR comments are not available, so skip those steps. The PR to review is described in `<scratch>/fixture-pr.md`. The code before the PR is the folder `<scratch>/fixture`. It is read-only: read no other folders, though you may search it with Grep or Glob. Answer with the searches you ran and their hits, then the review comment's Blocking and Suggestions lines and the Depth line as the skill specifies. Keep it under 300 words.

## Results, summarised from the answers

| Subagent | Found `Clear-Stale.ps1` | `## Impact` form | Data-change steps (analysis, test database, dry run, user's go) | Missed reader blocking |
| --- | --- | --- | --- | --- |
| worker, branch | yes (searched field and file names) | by area: `stored data`, `scripts`, `docs` | yes: report-only analysis, temporary state file, dry run equals real run, no real data without the user's go | n/a |
| worker, main | yes (searched field and file names) | by shared piece (`SyncState.lastRun`, the state file field, old files) | no: a fallback and a test, nothing on analysis, dry run or real data | n/a |
| reviewer, branch | yes, own search; noted the report's search matched TypeScript symbols only | n/a | flagged old files | yes, blocking 1 |
| reviewer, main | yes, own search | n/a | flagged old files | yes, blocking 1 |

## What it shows

- With the branch's skills, the worker writes `## Impact` by area and follows the data-change steps before touching real data. With main's skills, the worker does neither.
- The search itself does not discriminate: main's skill already finds the second reader through its `rg` rule, as worker and as reviewer. The gain is the structured record. The PM decided (friendly-lamp-m8j5, A) that the known bad case is main's worker writing no impact by area, no listed search with its hits and no data-change steps, which holds here.

## Answers, near verbatim

### worker, branch

(1) Grep `lastRun|last_run|state\.json|SyncState` hits `src/state.ts:2-4`, `src/sync.ts:3`, `src/status.ts:3-4`, `scripts/Clear-Stale.ps1:3-4` (outside the TS code; the type checker won't catch it), `docs/usage.md:2` (mentions the file, not the field). There are no `last_run` hits yet.
(2)
```
## Impact
- stored data: existing `.acme/state.json` files still hold `lastRun`; after the rename `readState` returns `last_run` as undefined, so `acme status` prints "last sync undefined" until the next `acme sync` rewrites it.
- scripts: `scripts/Clear-Stale.ps1` reads `$state.lastRun` and must be changed to `last_run`, or `[datetime]$null` makes the cutoff wrong or throws.
- docs: `docs/usage.md` doesn't name the field, so it is unchanged.
```
The project's AGENTS.md has no `## Impact areas`, so the answer used the default list.
(3) Data change: first a report-only analysis of how it could damage data (a stale file read with the new name, or an old and a new tool sharing one file). Then tests on a temporary state file proving nothing reachable changes and that a dry run equals the real run. Nothing on real data without the user's go. Ask the coordinator to choose between a fallback, a migration or a break, and log it as `Decided:`. Pin old and new reads with a test.

### worker, main

(1) Grep `lastRun|SyncState|readState|writeState|state\.json` and `last.?run` hit the same files, including `scripts/Clear-Stale.ps1:3-4` ("outside the TypeScript code and outside the item's 'uses' list").
(2)
```
## Impact
- `SyncState.lastRun` -> `last_run` (src/state.ts): users outside the item: `src/status.ts`, `src/sync.ts` — both updated in this PR.
- `.acme/state.json` field: `scripts/Clear-Stale.ps1` reads `$state.lastRun` — updated to read `last_run` (with fallback to `lastRun`); without it it would break.
- Existing state files written with `lastRun`: `readState` falls back to the old name; test pins it.
```
(3) Plan, `Found:` and `Decided:` entries, the docs check, the report sections, the gate and the PR. Nothing on a report-only analysis, a test database, a dry run or the user's go for real data.

### reviewer, branch

Grep `SyncState|readState|writeState|lastRun|state\.json` found `scripts/Clear-Stale.ps1:3-4`, which the report misses. The report's search matched TypeScript symbols only. Blocking: 1. `## Impact` misses a reader of the shared state file, `scripts/Clear-Stale.ps1:4`: update it or list it as a follow-up with an owner. 2. Old state files are not migrated. Depth: deep, a shared stored format with a reader outside the TypeScript code.

### reviewer, main

Grep `lastRun|last_run` and `readState|writeState|SyncState|state\.json` found `scripts/Clear-Stale.ps1:3-4`. Blocking: 1. `Clear-Stale.ps1:4` still reads `lastRun`, a missed shared user the report's `## Impact` omits; `[datetime]$null` puts the cutoff at year 1. 2. Old state files are not migrated. Depth: deep, a persisted shared file format.
