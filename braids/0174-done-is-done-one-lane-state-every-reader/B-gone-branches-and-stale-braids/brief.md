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

Expected size: about 460 lines in 15 files, half of it tests, plus the scratch-run script under `run/`.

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
- A reopened item (Done, then a planned or started move) no longer reads Done from its old merged PR: `statusOf` counts a merged PR only when it merged after the last reopening move, as 0174/A's `doneBlocked` does for the writers (review of 0174/A, https://github.com/exones/braid/pull/619#issuecomment-7818058393). Test it in `statusOf` and through `braid status`.
- A relaunch records `started` again when a drop, backlog or planned move followed the last `started` (`startBranch` for `--no-worktree` and `braid launch`, and the `alreadyStarted` retry in `src/commands/start.ts`), so a relaunched item's lane and its next merge's `done` follow. Test both paths.
- Shared: `loadLiveBraids`, used by nearly every command and the board.
- The braid's docs, as a whole (the docs strand folded in, the PM's slicing note of 2026-12-17): read everything 0174 changed, from 0174/A, and bring the docs from `docs` in `BRAID.md` up to date: `docs/decisions.md` (0174/A added D0174.1, narrowing D105: check it against the whole braid; add the stale marker and the gone-branch rule), `docs/braids-format.md` (lifecycle), `docs/board.md` (how a lane is chosen, nudges), `docs/cli.md`, the CLI help text, `README.md` and `docs/roadmap.md` where they say otherwise. A skill sentence made untrue goes to the coordinator as a proposal in report.md, not into the PR.

## Already decided

- See the braid's brief. No fetch is added: a gone branch is judged from the refs as the last fetch left them (`braid status` already says when that was).
- The stale age is 24 hours, a constant; no setting.

## Out of scope

- Where Done is recorded (0174/A). Pruning or deleting branches or worktrees (`braid clean`'s job).

## Plan

1. `branches.ts`: mark a local braid branch gone on origin; its copy only fills gaps.
2. `lifecycle.ts`: `statusOf` and `doneBlocked` share the reopening rule; `start.ts` records `started` unless it is the last move.
3. `stale.ts`: the derived mark, used by `list --open`, `status` and the card; a no-nudge regression test.
4. Try-out script under `run/`, docs, gate.

## Completion

- [x] A local braid branch gone on origin, still checked out in a worktree, doesn't override `main`'s copy or the record: the braid reads Done
  Proof: a test with a bare origin: merge, delete the origin branch, fetch with prune, keep the local worktree; `braid status` reads Done. Bad case: the old code reads Working.
- [x] A Working braid with no running thread, no open PR and no log or commit for 24 hours shows stale in `braid list --open`, `braid status` and the board card; one with any of them doesn't
  Proof: tests with a fixed clock, one per condition that clears it.
- [x] The board nudges no Done braid
  Proof: a nudge test with Done from the record and from a merged PR.
- [x] The braid's try-out holds: in a scratch repo a story's PR merged (a stand-in for GitHub's answer where `gh` can't be used), its origin branch deleted with a stale local worktree, and `braid status`, `braid list`, `braid check --plan` and the board's card all read Done
  Proof: the script and its output under `run/` in the strand's folder, readers side by side; the same script against `main` before this braid shows a reader not Done.
- [x] Docs from BRAID.md `docs` are up to date with everything 0174 changed (0174/A and this strand), as a whole
  Proof: report.md lists each doc in `docs` (public and internal) checked as updated or unchanged, and any skill sentence made untrue.
- [x] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
