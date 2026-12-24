---
id: '0196/D'
title: "The programme card shows what waits and what is still to do"
status: Planned
labels: ["kind:story", "tier:S", "ui"]
dependencies: ['0196/A', '0196/B']
order: 40
---

## Goal

The user sees on a programme's card how much is open for the PM: messages that wait unread, those taken to the worklist and still to do, and since when.

Expected size: about 120 lines in 5 files, and one mockup page.

## Start here

- The programme card and its marks in `web/src/App.tsx` (`LongThread`, the PM line); `docs/design/board-mockups/` for the form of a mockup.
- 0196/A's report (count and oldest), 0196/B's (open entries of the worklist, and the "too much for one thread" mark), and the brief of 0177 (Context size on the board), which adds a number to the same line.

## Change

1. **Mockup first**, one HTML page on made-up data, wide and at 390 px: nothing waiting, 4 waiting, 2 waiting and 23 still to do with the oldest 8 hours old, "too much for one thread", and the same line with 0177's context number. Two forms at most. Then stop with a proposal.
2. After the user's choice: `src/board/model.ts`, `src/commands/board.ts`, `web/src/App.tsx`, and the demo data.

## Already decided

- The words say "waiting unread", not "queue": a short queue doesn't mean the work is done, since a thread takes its messages off the queue before it works on them.
- "Still to do" comes from 0196/B's worklist file, read at most once per refresh.
- Unknown counts show nothing. A coordinator's own card gets the same line only if it costs no extra design.
- The user chooses the form, through the PM. The rest of the braid doesn't wait: the coordinator may have the mockup made between two other strands.
- Until the PM lifts them, on this PC: stop no process, no script that lists or watches all processes, no loops or bursts of commands, no local test suites or heavy builds, no demo board, no browser run. Suites run in CI.
- braid is public: no local paths, user names, client names or text of real messages in code, tests, docs or the PR. Tests use made-up messages. The page's pictures come from CI or from the PM's live check.

## Out of scope

- A list of the waiting messages, or buttons that move or cancel them.

## Plan

Step 1 (this run): the mockup page only, `mockup.html` in this folder, static HTML on made-up data. Then stop for the user's choice.

Step 2, after the choice:

- `src/board/model.ts` and `src/commands/board.ts`: each live programme (and coordinator card) gets `{waiting, todo, oldest}`, from the refresh's queue read (without the board's own worklist message) and one read of the worklist file; news entries (0196/C) are not counted; absent when either read is unknown.
- `web/src/App.tsx`: the line in the chosen form on the programme card, and on the phone's card and row, which show no swamped mark today.
- The demo data, and model and web tests: nothing, 4 waiting, 2 waiting and 23 still to do, unknown.

## Completion

- [ ] A mockup page with the states above, and the user's choice in the log
  Proof: the file in the item folder; the recorded answer.
- [ ] The programme card shows both counts and the oldest as chosen, nothing when nothing waits or the count is unknown
  Proof: model and web tests for nothing, 4 waiting, 2 waiting and 23 still to do, and unknown.
- [ ] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [ ] The worker gate from BRAID.md passes, as the PC's rules of the day allow
  Proof: the gate's output in report.md's Verified section; while suites run only in CI, the type check here and the PR's CI run with its test counts.
- [ ] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
