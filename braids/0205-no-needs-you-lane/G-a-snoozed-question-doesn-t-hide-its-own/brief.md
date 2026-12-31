---
id: '0205/G'
title: "A snoozed question doesn't hide its own item's merge"
status: Planned
labels: ["kind:task", "tier:S"]
dependencies: []
order: 70
---

## Goal

An accepted PR whose merge nobody asked for reaches the user also while a question of the same item is snoozed. Today it has no row, no message to the PM and no mark until the snooze ends, because any open request of the item counts as if the merge had been asked for.

Expected size: about 150 lines in 5 files, most of them tests.

## Start here

- The final PR's re-check, which reproduced it: https://github.com/exones/braid/pull/865#issuecomment-8243576598
- `src/board/model.ts`: `asksOf` (what sets `coordinator` and `own`, also for a snoozed request), and in `derive`: `waitsMerge`, `busy`, `unasked`, `mergeFault`, the `raise(key, "merge", ...)` line and `heldMerge`.
- `src/board/signs.ts` (`brokeOf`) and `src/board/rows.ts` (`rowsOf`): how the merge becomes a mark and a row.
- 0205/F's (A merge nobody asked for shows on a snoozed or queued braid too) `report.md` and its table in `test/board-rows.test.ts`: extend that way of testing.

## Change

- `src/board/model.ts`: the merge counts as asked for only by a request for that merge: one of kind `review`, or one that is done when that PR merges, of the coordinator or the PM, whether it is open, snoozed or with the PM. A request that names another PR isn't one for this merge. An FYI (kind `look`) never counts, also one done when the PR merges: "done when that PR merges" is for requests that ask something (the coordinator, fix round 1). Any other request (a question, decision, plan, action, FYI) no longer hides the merge.
- An open question of the item stays the card's first need, as today; the merge stands beside it by the rules of any other braid (the PM is told, the row after 60 minutes; without a PM at once).
- A snoozed request for the merge itself brings no row, message or mark: the user asked for quiet on exactly that.
- `busy` keeps reading every request, so a stall and failed checks are held off as today.
- With the item's own question snoozed, an accepted PR with failing checks showed no mark at all. With this change the merge's mark is there; check it and say in `report.md` what the card shows.
- Shared: `asksOf`, also used for the braid-level stall (`off`) and Done items. Only the merge's reading changes.
- `docs/board.md`: "Held, paused, snoozed, not active", and the sentence that starts "Alarm and merge rows of a braid whose alarms tell nobody": say which request counts as asking for the merge.

## Already decided

- The user, 2026-12-31, on curly-penguin-8cmm (One more fix strand for a merge hidden by its own snoozed question?): "A. One more fix strand (recommended)".
- 0205/F's rules stay: under a hold, a limit pause or a snoozed programme nothing is sent and the card keeps the quiet mark; a row that was pushed before may push again.

## Out of scope

- What counts as snoozed, held or not active; the other alarms; the skills; the braid's own `brief.md` and `report.md` (the coordinator's).

## Plan

1. In `asksOf`, hand back the item's open requests; in `derive`, count the merge as asked only by a request for that merge (done at that PR's merge, or a review naming no other PR), for the alarm, the quiet mark and a review with the PM; `busy` and `off` unchanged.
2. A table test in `test/board-rows.test.ts`, the quiet causes and failing checks: fail before, pass after.
3. `docs/board.md` and the report.

## Completion

- [x] A merge with no request for it reaches the user whatever else is asked on its item
  Proof: one table test: every kind of request (and none) x open / snoozed / with the PM x story / final PR / strand x with / without a PM. Each cell states the row, the message to the PM, the count and the card's mark, and proves its scene is on the card (the request is there in that state). The cells of a snoozed question fail before the change. Cells that can't occur are named with why.
- [x] A request for the merge itself, also snoozed, brings no second row, message or mark
  Proof: the `review` cells of that table, one with a request that is done when the PR merges, and one with a request for another PR, which doesn't count.
- [x] Under a hold, a limit pause and a snoozed programme the merge keeps its quiet mark with the item's own question snoozed, and nothing is sent
  Proof: a test per quiet cause for a story, a final PR and a strand; it fails before the change.
- [x] Nothing else changes
  Proof: the existing expectations in `test/board-rows.test.ts`, `test/board-climb.test.ts` and `test/held-lane.test.ts` stay, but for merge rows this rule changes, each named in report.md; CI's full suite on the PR's final head.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the type check's output in report.md's Verified section; the tests are proved by CI on the PR's final head.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
