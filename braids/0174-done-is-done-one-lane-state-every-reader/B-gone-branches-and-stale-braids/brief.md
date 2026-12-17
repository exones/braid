---
id: '0174/B'
title: "Gone branches and stale braids"
status: Planned
labels: ["kind:story", "tier:M"]
dependencies: ['0174/A']
order: 20
---

## Goal

A braid reads right when its branches go stale: a local braid or strand branch whose branch is gone on origin no longer overrides `main` or the record; a Working braid that nothing is moving is marked stale; and no Done braid is nudged. This strand ends with the braid's try-out: a scratch repo where a story merges and its branch goes stale, read by every reader at once.

Expected size: about 300 lines in 8 files, half of it tests, plus the scratch-run script under `run/`.

## Start here

- `src/braids/branches.ts`: `braidBranches`, `winners`, `loadLiveBraids`: which branch copy a brief is read from.
- `src/commands/coordinate.ts`: `braid status` lines (`branch local`), `branchState`.
- `src/board/model.ts` (`toCard`, the stalled alarm of D46), `src/board/nudge.ts`, `src/board/signals.ts`: the lane, the stall and the nudge.
- `src/commands/braids.ts`: `braid list --open`.
- 0174/A's report: how Done is now recorded.

## Change

- `src/braids/branches.ts`: a local branch whose upstream is gone on origin (configured upstream missing after a fetch, or no `origin/<same name>` while origin has been fetched) is not read as a live copy when `main` (HEAD) or the record has the item; it stays visible to `braid clean`.
- A derived "stale" marker for a Working braid with no running thread of any role (coordinator included), no open PR and no log entry or commit on its branches for 24 hours: shown on `braid list --open`, the `braid status` line and the board card. Not a status, not a lane, not stored.
- Find why planned rows that never started read Working in the reported programme (r2v7), fix it if it is in this code, or route it as a leftover.
- A regression test that the board nudges no Done braid (with Done from the record, and from a merged PR), and none whose branch is gone on origin.
- Shared: `loadLiveBraids`, used by nearly every command and the board.

## Already decided

- See the braid's brief. No fetch is added: a gone branch is judged from the refs as the last fetch left them (`braid status` already says when that was).
- The stale age is 24 hours, a constant; no setting.

## Out of scope

- Where Done is recorded (0174/A). Pruning or deleting branches or worktrees (`braid clean`'s job).

## Completion

- [ ] A local braid branch gone on origin, still checked out in a worktree, doesn't override `main`'s copy or the record: the braid reads Done
  Proof: a test with a bare origin: merge, delete the origin branch, fetch with prune, keep the local worktree; `braid status` reads Done. Bad case: the old code reads Working.
- [ ] A Working braid with no running thread, no open PR and no log or commit for 24 hours shows stale in `braid list --open`, `braid status` and the board card; one with any of them doesn't
  Proof: tests with a fixed clock, one per condition that clears it.
- [ ] The board nudges no Done braid
  Proof: a nudge test with Done from the record and from a merged PR.
- [ ] The braid's try-out holds: in a scratch repo a story's PR merged (a stand-in for GitHub's answer where `gh` can't be used), its origin branch deleted with a stale local worktree, and `braid status`, `braid list`, `braid check --plan` and the board's card all read Done
  Proof: the script and its output under `run/` in the strand's folder, readers side by side; the same script against `main` before this braid shows a reader not Done.
- [ ] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [ ] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [ ] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
