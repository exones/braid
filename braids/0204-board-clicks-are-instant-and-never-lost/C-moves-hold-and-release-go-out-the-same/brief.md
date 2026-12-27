---
id: '0204/C'
title: "Moves, Hold and Release go out the same way"
status: Planned
labels: ["kind:story", "tier:L", "ui"]
dependencies: ['0204/B']
order: 30
---

## Goal

Queue, Unqueue, Back to the queue, the order, To backlog, Undo drop, Hold and Release move the card at once and go out like the answers, in the order they were clicked.

Expected size: about 700 lines in 12 files.

## Start here

- 0135/K, 0135/J and 0135/N are in: `web/src/Working.tsx` and `src/board/working.ts` (positions and counts), `HeldInLine` in `web/src/Lanes.tsx` (a held braid stands dimmed in its line and can be dragged), `src/commands/queue.ts` (`--take` keeps a free place).
- [The approved mockups](../mockups/outgoing.png), frame 5, except Merge and Start.
- `src/board/lane-moves.ts`, `src/board/held-moves.ts`, `src/board/holding.ts` (`holdAction`, `goAction`, `sendGo`), `src/board/action-thread.ts`.
- `src/braids/planqueue.ts` (`mustPush`), `src/braids/pauses.ts` (`claimOwed`, `settleOwed`, `.braid/hold-delivery.json`).

## Change

- These actions save the click and reply; the runner of 0204/A runs the action's code of today, in its thread.
- **More than one write.** Hold, Release and a held card's moves write several times (the line, the hold, the plan). Each write carries the click's id, so a second try goes on after the last one that was made.
- **Order:** clicks on one programme or its braids go out one after the other. A Release waits for the Hold before it. A Hold passes waiting clicks of other programmes.
- **The plan's branch** is only written where it can be pushed (`mustPush`): without a network a move stays "saved here" and the card says "going out".
- **On the page:** the moved card stands in its new lane with a dashed edge until the click is out. Hold shows "Holding: 1 of 3 agents told" until all are; the card isn't shown as held before. Refused: back where it was, with the reason and OK.
- A moved card has no position of its own in Working until the record has it; a held one keeps its position in the line. The counts ("N at work, M waiting") follow what really runs, not the click.
- What the page shows comes from one function over the last snapshot (0204/A's), so the counts and the lanes agree.
- **From 0204/A's review:** `endingsOf` in `test/board-outgoing-table.test.ts` returns an empty list when the request can't be read, so a cell that expects nothing on the record passes then too. Let it fail there when the moves join that table.
- Shared: `laneMoveActions`, `holdAction` and `goAction`; the commands behind them, which don't change.

## Already decided

- The refusals of today stay. What the last snapshot knows is refused before the save.
- **Isolation:** a test board or a demo runs with a home of its own (`~/.braid` is never used) and a `trace.json` of its own that names a copy of the database. A copied `trace.json` still names the real one. No `braid board service ...`, no real Scheduled Task, no clipboard.
- Drop and Close programme stay as they are: they ask about running work first.

## Failure modes

Each has a regression test:

- The board is killed between two writes of a Release, and of a programme's Hold.
- Hold, then Release, while both are outgoing: the agents end released and hear both in order.
- Queue at a position, then a drag, then Unqueue, offline.
- The PM changes the line or releases the hold meanwhile.
- An order that names a braid which was taken meanwhile, by the PM's `braid queue --take` or because a place got free.

## Out of scope

- Merge and Start (0204/D). What a hold or the line means.

## Completion

- [ ] Each of these actions replies without `git`, `gh` or `t3`, and the page's data shows the card where it goes
  Proof: a test per action with runners that never answer; they fail on `main`.
- [ ] Every case under Failure modes ends in the state the clicks asked for, once, or comes back with its reason
  Proof: one test per case with a real local git repository. Known bad case: without the click's id on the second write, the kill test of the Release must fail.
- [ ] "Held" shows only once the hold is on the record, and "Holding" until every agent was told
  Proof: tests with an agent that can't be reached and with one that is told late.
- [ ] The page matches frame 5 for these cards, on a desktop and on a phone
  Proof: screenshots from the demo beside the mockups.
- [ ] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [ ] The worker gate from BRAID.md passes
  Proof: the type check's output in report.md's Verified section; the tests are proved by CI on the PR's final head.
- [ ] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
