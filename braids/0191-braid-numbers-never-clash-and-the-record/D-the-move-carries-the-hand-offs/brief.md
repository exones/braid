---
id: '0191/D'
title: "The move carries the hand-offs"
status: Planned
labels: ["kind:task", "tier:S"]
dependencies: ['0191/A', '0191/B', '0191/C']
order: 40
---

## Goal

A hand-off on the record branch moves to `braid-records` like every other record file, also one that an older braid writes on `braid-requests` after the move. `main` got the hand-offs (`handoffs/`, 0193/A, #773) after 0191/B built the move, so no test covers the two together.

Expected size: about 60 lines in 2 files.

## Start here

- `src/braids/requests.ts`: the `REQUESTS` spec (`folders`, `merge`, `onDemand`, `old`), `mergeHandoff`; `src/braids/gitbranch.ts`: `lateChangesG`, `takeInG`, `rebaseG`, `viewAtG` with `onDemand`.
- `src/braids/handoffs.ts`, `src/commands/handoff.ts`: how a hand-off is written and read.
- `test/record-move.test.ts`: the move's tests; `test/handoffs.test.ts`.

## Change

- `test/record-move.test.ts`: the record that moves holds a hand-off too. New cases: a hand-off written on the old branch after the move is printed by `braid handoff` after its fetch, and the next write takes it in; one name written on both branches keeps both texts; an offline replay (`rebaseG`) keeps a hand-off taken in. One of them through the asynchronous writer, where hand-offs aren't loaded beforehand.
- `src/`: only when a test shows a fault.
- `docs/braids-format.md`, "Renumbering": an estimate is given again with its why and its `--by`; without it the PM's estimate on a forwarded request is recorded as the coordinator's (the last review of #771). And the hand-offs under `handoffs/0005/` on the record: say where they stay, or how the renumbered braid gets the newest one, whichever the commands allow.

## Already decided

- From reading the merge of `main` (0ddb92cc): `handoffs/` is one of the spec's folders and has its own merge, so the move should carry it as it is. The tests prove it or show the fault.
- 0097/R (The faster commands go into main without the board's part) joins its faster writer with the move after 0191 is in `main` (the PM, 2026-12-24): nothing to prepare here.
- No local tests, gates or builds (the PM, 2026-12-24): CI proves, and `braid accept` checks it, so there is no box for it.
- This repository's real record branch stays where it is until the PM has checked the move live: never run this branch's `dist/cli.js` in a checkout of this repository, and never push a `braid-records` branch to its origin.

## Out of scope

- The hand-off command itself, and any other change to the move.

## Plan

- Tests in `test/record-move.test.ts`: a hand-off in the moved record; a late one (printed, taken in, and lost with taking in off); one name on both branches, through the asynchronous writer; an offline replay.
- From reading the code no fault is expected: `handoffs/` is in the spec's folders, and `lateChangesG` and `rebaseG` read with `cat-file`, not through the view. `src/` stays unless CI shows one.
- `docs/braids-format.md`, Renumbering: `braid eta --by` in step 6, a step for the hand-offs.

## Completion

- [x] A hand-off reads the same before and after the move, and one written on the old branch after it is read after a fetch and taken in by the next write, with nothing lost
  Proof: the new cases in `test/record-move.test.ts` pass in CI on both systems; the run with taking in switched off loses the late hand-off.
- [x] The renumbering steps cover the estimate's `--by` and the hand-offs
  Proof: each statement is checked against the code it names, in report.md.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
