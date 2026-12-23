---
id: '0190/L'
title: "The last word after a release matches the braid's place in the line"
status: Planned
labels: ["kind:task", "tier:M"]
dependencies: []
order: 75
---

## Goal

After a release, the last message each agent has says what is true: go on, start nothing, or back in the line. An agent the go didn't reach is seen on the board and can be released again.

Expected size: about 200 lines in 8 files, about a day's work.

## Start here

- `src/board/steerer.ts`: `goAfter` (the board's own late go after a hold text) and `pmHoldSend` (the same for a PM).
- `src/board/holding.ts`: `sendGo` (the go texts of every release), `goAction` (the board's Go), `reportUnreached` (the FYI when a go didn't arrive).
- `src/commands/pauses.ts`: the release commands. They clear the hold, then call `sendGo`.
- `src/commands/queue.ts`: `placeForGo` puts a released braid back in its programme's line.
- `braids/0190-sweep-3-the-bugs-among-the-ideas-and-the/A-a-release-always-gets-every-agent/report.md`: what 0190/A changed here; `test/board-hold-all.test.ts` holds its fake T3 with a release in a second process.
- `braid inbox show 2026-12-23-28l5` (once taken, `braid inbox --all` finds it).

## Change

Found by the PM's live check of #689 (0190/A) at 45dee3f3, against a scratch board with hold sends of 4 to 10 s:

1. **Wrong queue text.** Releasing a braid's own hold clears the hold first and puts the braid back in the line a few seconds later. A late go of the board that reads in between says "Go on where you left off" although the braid is queued. 10 of 15 runs sent the wrong text, in 7 it was the last go, and 3 were never corrected (`main` before 0190/A: 1 of 9). Where: `goAfter` reads the line from the plan, `placeForGo` in `sendGo` writes it after the hold is gone.
2. **A go lost when the board is killed.** The board records its own Go and is killed before the go texts leave, or while a hold is in flight and the CLI's go overtakes it. The agent stays on Hold; card, status and requests show nothing; a second `braid release` says "was not paused; nothing changed". In `main` before 0190/A too.
3. **The late go refused twice by T3.** The agent stays on Hold and only the board's log says so: no FYI, no retry. In `main` before 0190/A too. Where: `goAfter` drops the result of its `send`; `sendGo` reports the same case through `reportUnreached`.
4. 2026-12-23-28l5, **A wake kept back by a hold says "go on" to a coordinator told to stay put.** `answerWakeMessage` and `followerMessage` in `src/board/wake.ts` end with "Go on where you left off", also for a braid that never started or is back in the line. The same fault as finding 1 from another sender.

One commit per finding, its message naming it.

- Shared: `sendGo` (the board's Go and the three release commands), `placeForGo` (every Go), `goAfter` (every hold send).

## Already decided

- Starts: now. 0187's braid branch (Sweep #2: the small unowned fixes, #678) is merged into this braid branch at c086603e, before #678 is in `main`.
- 0190/E, F, G and L run side by side: stay out of src/commands/queue.ts (F), src/braids/holds.ts, src/board/model.ts, src/board/programme.ts and web/ (G); `placeForGo` is called, not changed. If a finding can't be fixed without one of them, stop and say so. docs/board.md is shared with G: only the hold and release sections.
- One rule for "go on, start nothing, or back in the line", used by `sendGo`, `goAfter` and the wake, instead of three copies.
- The texts themselves stay as they are (`goText`, `goLineText`, `goUnstartedText`, `backlogText` in `src/board/steer.ts`).
- Finding 3 uses the FYI that `reportUnreached` already writes: no new kind of request.
- Finding 2 needs to be remembered over a restart. A field on the existing local pause record is fine, if records without it still load. A new state, file or record kind on `braid-requests` is not: stop and propose it.
- A release that has nothing left to do still says so; it only sends again to an agent whose go is known not to have arrived. Nobody gets two goes in the ordinary case.
- 0097/D (The board's event loop never blocks) merges later across src/board/, and 0097/J changes src/board/t3.ts and src/board/t3-mcp.ts: small hunks, and stay out of those two files.
- An entry that turns out bigger than about half a day is not fixed here: the report says so with why.

## Plan

1. One rule in `src/board/released.ts` for go on, start nothing or back in the line; releases write the line while still held.
2. A late go T3 refuses writes the FYI.
3. Owed go texts in the local delivery file, sent by the board or a second release.
4. The wake reads the same rule.

## Out of scope

- The smaller finding of the same check, seen once and not compared with `main`: an answer can start about 1 s before the CLI's go when the release comes while holds go out. If the work shows its cause, name it under "For later items".
- Reminders, nudges and queue messages that repeat after a restart (2026-12-23-c5sy).
- Skills, AGENTS.md, CLAUDE.md, BRAID.md and presets. Any loosened check.

## Completion

- [x] The last word a coordinator gets matches the braid's place in the line, however the release and the board's late go overlap
  Proof: a test with a second-process release and slow sends that pauses between the cleared hold and the line's write, red on the old code; and at least 15 runs of the live check's setup (a fake T3 with 4 to 10 s sends) with no wrong last text. One wrong last text fails it.
- [x] A go lost because the board was killed is seen, and a second release or the restarted board delivers it
  Proof: tests that stop the board after its Go is recorded and before the texts leave, and with a hold in flight that the CLI's go overtakes; red on the old code. An agent whose last text is the Hold fails it.
- [x] A late go that T3 refuses twice shows as an FYI on the board
  Proof: a test with a fake T3 that refuses the go twice, red on the old code.
- [x] A wake sent after a release tells nobody to go on whose braid never started or is in the line
  Proof: tests for both states and for a running braid, which still reads "Go on where you left off".
- [x] An ordinary release still sends each agent exactly one go
  Proof: the tests of 0190/A in `test/board-hold-all.test.ts` and `test/programme-switch.test.ts` pass, and one counts the go texts per thread.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] CI's full suite is green on Windows and Ubuntu on the final code (local tests stopped by the user on 2026-12-23)
  Proof: the CI run at the last commit that changes code, linked in report.md.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
