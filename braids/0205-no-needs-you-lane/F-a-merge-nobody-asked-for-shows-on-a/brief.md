---
id: '0205/F'
title: "A merge nobody asked for shows on a snoozed or queued braid too"
status: Planned
labels: ["kind:task", "tier:S"]
dependencies: []
order: 60
---

## Goal

An accepted PR whose merge nobody asked for always reaches the user. Today it disappears from the panel, the count, the pushes and the card's marks when any question of its braid is snoozed, or when its braid is in its programme's line with nothing running.

Expected size: about 150 lines in 6 files, most of them tests.

## Start here

- The final PR's review, which reproduced it: https://github.com/exones/braid/pull/865#issuecomment-8239675714
- `src/board/model.ts`: `hushOf` (the whole braid is hushed), and the `merge` fault in the lane's derivation. `src/board/alarms.ts`: `hushed`, `toldLine`.
- `src/board/rows.ts`: `rowsOf` skips a quiet alarm. `src/board/signs.ts`: `brokeOf` drops a `review` need that has no alarm.
- `docs/board.md`: "Held, paused, snoozed, not active" and the sentence that starts "Alarm and merge rows of a braid whose alarms tell nobody".

## Plan

`hushOf` gets a third value `soft` (a snoozed question, or not active) that `hushed` lets the merge through; under `all` and `paused` the merge's need gets a quiet mark. Tests in `test/board-rows.test.ts`, the merge's rows of the table in `test/board-climb.test.ts`, `docs/board.md`.

## Change

- **A snoozed question of the braid, or a braid that isn't active** (in the line or not started, nothing of it running): its merge goes on as on any other braid. The PM is told and the row comes after 60 minutes; without a PM the row comes at once. It is counted and pushed once.
- **A snoozed programme, a hold, a limit pause:** nothing is sent and there is no row, as now. The card keeps a mark for the merge ("Merge PR #N"), in the quiet look of a merge that isn't the user's yet, so it isn't gone from the board.
- When such a quiet time ends, the merge goes on by the rules that exist: no agent is told a second time; a row that was already pushed comes back and pushes again, as every row does.
- Shared: `hushed` and `Signals.hush`, used by every alarm of a braid. Only the merge changes.
- The two places in `docs/board.md`.

## Already decided

- The other alarms (failed checks, a stall, an unreadable brief, a long turn) stay silent on such braids, as 0205/B built it: their card keeps "Something broke".
- The PM's own merge messages keep their words.

## Out of scope

- Which braids count as snoozed or not active. The skills.

## Completion

- [x] A merge with no request reaches the user with a question of another strand snoozed, and on a braid in the line with nothing running
  Proof: tests for both, with and without a PM: the message to the PM, the row at its time, the count, one push, and the mark "Merge PR #N"; they fail before the change.
- [x] Under a snoozed programme, a hold and a limit pause nothing is sent, and the card keeps the merge's mark
  Proof: a test per case, also for the moment it ends: one row, no agent told twice, and a row that comes back pushes once more.
- [x] Nothing else changes
  Proof: the tables of every alarm in `test/board-climb.test.ts` and of slots and places in `test/held-lane.test.ts` pass with their expectations unchanged, but for the merge's own rows, each named in report.md.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the type check's output in report.md's Verified section; the tests are proved by CI on the PR's final head.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
