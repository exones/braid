---
id: '0171/B'
title: "Back to the queue, and Go to the line, on the board"
status: Planned
labels: ["kind:story", "tier:M", "ui"]
dependencies: ['0171/A']
order: 20
---
## Goal

The user's moves for the line on the board, and the messages that make them reliable: "Back to the queue" on a Working card, the started-and-paused card in Queued, the coordinator's message when its braid is put back, and Go returning a held braid to the line (its old place, or the front). The braid's "Decided at planning" 8 and 9 are this strand's spec, on top of 0171/A.

Expected size: about 400 lines in 8 files, plus the mockups.

## Start here

- The braid's brief (`../brief.md`), "Already decided", and 0171/A's report (what it named and built).
- `src/board/lane-moves.ts` (`laneMoveActions`: queue, unqueue, order, backlog, drop, undrop) and `web/src/Lanes.tsx` (the buttons, drag and drop, ▲ ▼ on a phone).
- `src/board/queuewake.ts` (`lineChange`, `queueWaker`, `BY_PM`): where the board notices a line change and wakes the PM; the coordinator's message goes the same way.
- `src/board/holding.ts` (`sendGo`, `goAction`), `src/braids/holds.ts` (`goBraid`, `goProgramme`, `goAll`), `src/commands/pauses.ts` (`releaseCommand`, `resumeHoldCommand`), `src/board/steer.ts` (`goText`, `pmGoText`).
- `web/src/App.tsx`: the card (`QueuedLine`, the `done/total` progress), the programme panel's counts.
- `docs/board.md` "Moving cards", "Queued", "Hold and Go".

## Change

- **Mockups first** (converge loop): on realistic test data, show (1) a Working card with "Back to the queue" next to Hold, and what the card reads while its step finishes; (2) the Queued lane with a new braid, a started one (started n/m, its place, "not in the line" for an old record) and a row with no braid yet ("P73 · not planned yet", "planning" while its coordinator plans); (3) a held braid before and after Go (old place; front of the line). Stop and send them; build only after the user approves.
- The row card: a `P<n>` item of the line with no braid shows as a card in Queued in its place, with the row's title; it can be reordered and unqueued like a braid card; it has no Start or Hold.
- The board's action `requeue` (or a new case of `queue`) in `laneMoveActions`, through the same `queueCommand` as the CLI, offered on a Working card of a braid in a running programme; refusals show as today's toast.
- The coordinator's message: when the running board sees a started braid join the line by a move that was not the coordinator's own, it sends that braid's coordinator thread one message: finish the current step to its PR (CI and review run), start nothing new, end the turn; the PM's continue resumes it. Sent once per joining; a coordinator-made move (0171/A's commit marker) and a PM move wake no coordinator; a board restart may miss one (as D0162.6), and the launch refusal of 0171/A is the net.
- Go to the line: releasing a hold of a braid in a running programme puts a started braid that is not in the line at the front (`--at 1`) and leaves one in the line where it is; one commit per Go; the Go text to its coordinator says it is back in the line at place k and waits for the PM's continue; the PM's Go text says the line changed. A braid in no programme: today's Go. One code path for `braid release`, the board's Go, a programme's Go and Hold all's Go.
- Shared: `sendGo` and the Go texts (`src/board/holding.ts`, `src/board/steer.ts`), read by every board's Hold and Go; `goBraid`/`goProgramme`/`goAll` (`src/braids/holds.ts`), read by the CLI and the board.

## Already decided

- The braid's "Already decided" holds; planning decisions 8 and 9 are this strand's.
- The button's name is "Back to the queue" unless the user picks another at the mockups.
- A hold still stops running agents as today; "Stop now" is hold, then Go.

## Out of scope

- The lane rule, slots, `braid wait --for pm`, `--take` and the launch refusal (0171/A).
- Skill text (0171/C).

## Completion

- [ ] The user approved the mockups, and the board built matches them
  Proof: the approval recorded in the log (request handle and the user's words); screenshots of the built board on the same test data in `run/`.
- [ ] A queued row with no braid shows as "P<n> · not planned yet" in its place, and moves and unqueues like a braid card
  Proof: a board test on test data with a row item; the built board's screenshot in `run/`.
- [ ] "Back to the queue" on a Working card puts the braid in the line through `queueCommand`, and its coordinator gets one message; a coordinator's or PM's own move sends none
  Proof: tests on `laneMoveActions` and the board's line-change handler with a fake T3: one send for the user's move, none for the marked commits, none on the next refresh.
- [ ] Go returns a held braid to its old place in the line, or to the front if it had none, with Go texts that say so; a braid in no programme gets today's Go
  Proof: tests for held from Queued (place kept), held from Working (front, one commit), a programme Go of both, Hold all's Go, and a braid with no programme; each fails before the change.
- [ ] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [ ] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [ ] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.

## Plan

1. Mockups first (`run/mockups.html`, rendered to `run/mockup-*.png`) on demo-style test data; stop until the user approves.
2. Then: `requeue` in `laneMoveActions` through `queueCommand`; the board's coordinator message beside the queue wake; the row card and the started Queued card; Go to the line in one code path for `release`, the board and programme Go; the "not in the line" card move fix (review of #600); docs; tests.
