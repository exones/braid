---
id: '0204/G'
title: "A Merge that waits doesn't go out after a later Hold"
status: Planned
labels: ["kind:task", "tier:S"]
dependencies: []
order: 70
---

## Goal

A Hold stops everything the user pressed before it, a waiting Merge too. Today a Merge that waits because GitHub or T3 can't be read is sent to the coordinator later, even when the user pressed Hold meanwhile and the Hold is on the record. Before this braid that couldn't happen: a Merge was sent at the click or not at all.

Expected size: about 100 lines in 6 files, most of it tests.

## Start here

- The review of the final PR: https://github.com/exones/braid/pull/855#issuecomment-8176115259 (suggestions 1, 2 and 4). It reproduced the first with a temporary test.
- `src/board/launch-clicks.ts`: `refuseHeld` looks only at Holds that are still on the outgoing list. `mergeAsk` in `src/commands/board.ts` reads no hold; `startAsk` beside it does.
- The rules for an old click against a later hold, from 0204/C: `docs/board.md`, "Moves on their way" and "An old click undoes no later Hold", and `overtaken` and what is near it in `src/board/move-clicks.ts`.
- `test/board-launch-clicks.test.ts`; for the page, `useGuard` in `web/src/waits.ts`, as `CardMark.tsx` and `CameBack.tsx` use it.

## Change

- **Merge:** right before T3 is asked, on fresh reads, a Merge is refused when the braid, its programme or everything (Hold all) is held on the record by a hold made after the Merge was pressed. It comes back on its card with the reason, like a refused Start. The same for a Merge the browser kept and sent later. When it can't be told which came first, it is refused.
- **Send now:** the button in the Outgoing list and in its note (`web/src/Outgoing.tsx`) gets the phone's tap guard.
- **Start:** find out whether a coordinator is told of a Hold that was pressed while its launch was already running, so before its thread existed. Show it with a test. If it isn't told and the fix is small, fix it here; otherwise stop and report before changing more.

## Already decided

- A Merge pressed on a braid that is already held stays as it is today: it goes out. Changing that is a choice for the user (leftover 2026-12-29-ap3l), so don't.
- Reuse the comparison of 0204/C, not a second one. No new field in stored files unless the comparison can't be made without it; then say so in the report.
- Shared: `src/board/launch-clicks.ts` and `src/commands/board.ts` (Start and Merge of every project's board).

## Out of scope

- The leftovers of 0204, `braid accept`, and what a coordinator does with a merge message under a hold.

## Plan

1. Merge: after the checks, before T3 is asked, look on a fetched record for a hold in force made after the press, with the comparison of 0204/C (`move-clicks.ts`); the Merge click keeps the holds' presses as a Go does, and takes the browser's `age` as a move does.
2. Send now: `useGuard` on the list's row and on the note.
3. Start: a test with a launch that is held open while Hold is pressed.

## Completion

- [x] A waiting Merge isn't sent after a later Hold of its braid, its programme or everything; one pressed on a braid that is already held still goes out
  Proof: tests in `test/board-launch-clicks.test.ts` with a GitHub that can't be read, then the Hold recorded, then GitHub back: no message to T3, and the card says why. The three kinds of hold, and a Merge kept by the browser. They fail on the code before the fix.
- [x] A tap already on its way doesn't press Send now on a phone
  Proof: a page test beside those of the other guarded buttons, red before the change.
- [x] It is known whether a coordinator still launching is told of a Hold pressed meanwhile
  Proof: a test that presses Hold during the launch; report.md says what happens, and what was fixed if anything.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged; `docs/board.md`, "Start and Merge on their way", says what a later Hold does to a waiting Merge.
- [x] The worker gate from BRAID.md passes
  Proof: the type check's output in report.md's Verified section; the tests are proved by CI on the PR's final head.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
