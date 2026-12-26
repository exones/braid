---
id: '0135/P'
title: "A refused braid waits for a place, no go and refusal in turn"
status: Planned
labels: ["kind:task", "tier:M"]
dependencies: ['0135/K']
order: 60
---

## Goal

With the pace on, `braid launch`, `braid queue --take` and the board agree on whether a braid's next step needs a place. Today a refused braid can be told it may go on, launch, and be refused again, round after round.

Expected size: about 60 lines of source and docs, and tests.

## Start here

- The review of PR #834, finding 1: https://github.com/exones/braid/pull/834#issuecomment-8099255036. It names the cause, both cases and how it was reproduced.
- `src/pace/taken.ts` (`nextStart`, `goingOn`, `workedLately`), `src/pace/gate.ts` (the launch's part of `claimPlace`, `reserveTurn`).
- Their users: `src/commands/launch.ts`, `src/commands/queue.ts` (`placeCheck`, the take), `src/board/queuewake.ts` (`nextOf`, `waitersOf`, "the next step needs no place").

## Change

- **The fault:** `nextStart` says "needs no place" when any open item of the braid is Working and was worked on in the last 24 hours. The launch of another strand of that braid is refused all the same: when the braid is marked to go back, and also without a mark when the places are full.
- **Wanted:** a braid whose launch was refused stands in its line as one that waits for a place. The take doesn't give it out and the board doesn't say it can go on until a place is free for it; it gets its turn ("a place is free") as any other started braid does. Then its launch goes ahead.
- **Must stay:** finishing never waits. A relaunch, a fix or a review of an item worked on in the last 24 hours needs no place. A braid that is in the line only to finish such an item, with no other strand to start, still goes on without a place. An answer still counts as work (D0135.8). With `shadow` and `off` nothing changes.
- Choose the simplest rule that holds in all these cases, and write it once, used by all three. Say in the plan which cases can't be told apart from what is on record, and what then happens. **If it needs a new stored field, or changes what the user approved, stop and propose it.**
- Docs: `docs/cli.md` ("Waiting for a place") and `docs/decisions.md` where the rule is stated.
- Shared: `nextStart`, used by the take and the board's wake; `docs/board.md` only if it says otherwise.

## Already decided

- D0135.6, D0135.8 and D0135.10 hold: what waits, 2 hours and answers, who goes back.
- It goes into 0135's final PR, because the review of #834 blocks on it.

## Out of scope

- How many places there are, the forecast, the marks, the page, skill files. `limits.md`, "No free place", must become true through the code; if it can't, say so in the report.
- The words on a marked story or last strand (a leftover).

## Plan

- Failing tests first (`test/launch.test.ts`): launch refused, take, board tick, place free, take, launch, marked and unmarked; the start-on-record relaunch.
- One rule in `nextStart` (`src/pace/taken.ts`), which every caller asks about a braid in the line: it needs a place while it has a strand to start (Planned, or Working but quiet, with its dependencies in the braid done), also beside an item at work. With none, finishing needs no place. No new field.
- `braid launch` shares `startedBefore` with that rule (worker record or start on the record), so an item the take gives out to finish isn't refused.
- With the mode `on`, a relaunch of an item that goes on passes the line refusal and leaves the braid where it stands (review of #835).
- Can't be told apart on record: why a braid is in the line. One sent there by hand to finish an item while it has another strand to start waits for a place.

## Completion

- [x] After a refused launch, the take and the board treat the braid as one that waits for a place, until one is free; then it is told once and its launch goes ahead
  Proof: a test that goes launch refused, take, board tick, place free, take, launch, in both cases (marked; no mark and the places full) with another strand of the braid still at work. It fails on the code before the change, with the round of go and refusal.
- [x] Finishing never waits: a braid with only an item worked on in the last 24 hours goes on without a place, also from the line and after an answer
  Proof: the tests that exist for it still pass unchanged, and one more for a braid in the line.
- [x] With the mode `shadow` or `off` nothing changes
  Proof: a test of the same data in both modes.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the type check's output in report.md's Verified section; CI on both systems for the tests.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.