---
id: '0086/E'
title: "Hold and Go on cards and programmes"
status: To Do
labels: ["kind:story", "tier:L", "ui", "ask:quality"]
dependencies: ['0086/C', '0086/D']
order: 50
---

## Goal

The user holds a braid or a programme from the board, with a reason, and lets it go again with Go. The hold is recorded where the board reads it (0086/C), and the board tells every thread that must know by code: the hold text goes to each thread of the braid that works now and to its coordinator (for a programme, also its PM), and the board counts each thread's own `Held:` reply and shows who still works. Go clears the hold and sends each its go text. As 0086/A's approved mockups (frames 4 and 5) show.

Expected size: about 550 lines in 12 files, tests included.

## Start here

- The parent brief `braids/0086-board-lanes-collapse-held-lane-hold-all/brief.md`, "Already decided": "A Hold button with a reason, and Go, on a braid's card and on a programme; the board tells the coordinator or the PM (idle: `t3 thread send`; busy: 0064's steering)", the seam for 0080, the programme rules.
- `braids/0086-board-lanes-collapse-held-lane-hold-all/A-mockups-lanes-holds-programmes-and-what/mockups.html` frames 4 and 5, its `report.md` and log: the approved design.
- 0086/C's `report.md`: the hold record and the hold and go functions.
- The board's pause by code, which this reuses (0074/C, D108): `src/board/steer.ts` `targetsOf` (the threads a braid's pause reaches: workers, every recorded thread, the coordinator; today filtered to one provider), the pause texts and how a `Paused:` reply is read; `src/board/steerer.ts` (the sends, the 10-minute count, `Replies`, the no-answer list); `src/braids/pauses.ts` `Replies`, `NoAnswer`.
- `src/commands/board.ts`: the actions (`POST /api/action/<name>`), the `resume` action around line 487 ("A later Go (P5's holds) reuses this action with its reason"), the demo board's fake actions.
- `web/src/App.tsx`: `Actions`, `BraidResume`, `PauseLine`, `ProgrammeCard`.
- `docs/board.md` "Actions and the session token", "The board pauses and resumes".

## Change

- One delivery seam: a function that delivers a hold or go text to one thread (today `t3 thread send`; a send to a busy thread queues behind its turn). 0080 replaces its body by an interrupt; nothing else calls `t3 thread send` for a hold.
- Hold texts, self-contained like the pause texts: for a worker or any recorded thread "Hold from the user: <words>. Stop at a clean point: finish or undo the current step, commit and push, log a checkpoint, start nothing new, and end the turn with `Held: <item> <head>`. Until Go, note any wake and end the turn."; for a coordinator the same with `Held: <number>`, start and merge nothing; for a PM one text naming the braids. Go texts like the resume texts. Wording final in your plan; keep them short.
- Targets: as `targetsOf` gives them, for every provider (not one), plus the coordinator even when idle, and for a programme its PM.
- Actions `hold` `{ braid | programme, words, waitsFor? }` and `go` `{ braid | programme }` (or `go` as the `resume` action with its reason, as its comment planned): record through 0086/C's functions, then send by the seam and count the `Held:` replies as the limit pause counts `Paused:` (sent, answered, still working with thread links). A refused or failed send is shown, never hidden. Go on a braid held for its programme says so and offers the programme's Go.
- The card and the programme card: Hold (icon-only, tooltip; a small form: reason required, waits for optional), the holding progress, Go on a held card. As the mockups show.
- The board never resumes, nudges or wakes a held braid (0086/C's reader), and Go is the only board action that clears a hold.
- `--demo`: the buttons work on fake data.
- Tests: the targets of a braid's hold across providers; the texts; a `Held:` reply counted; a thread still working listed; a failed send shown; Go clears only that hold and sends go texts; a programme Hold records each open braid and tells the PM; the seam is the only sender.

## Already decided

- One mechanism for Hold and the limit pause's sends and counts (0074/C's code), not a second one (the programme rules: "lean more to reliable calls").
- Interrupting a running turn through T3's API is 0080's; here a busy thread gets the text at its next turn, and the board says it still works.

## Out of scope

- Hold all across projects and its summary (0086/F). The programmes panel's groups (0086/G). The skills' rules for a hold (0086/H).

## Failure modes and required regression tests

- A send fails, or T3 is down: the hold is still recorded and the card says which threads weren't told (test).
- A thread never answers `Held:`: it stays listed as still working with its link (test).
- Go while the holding count runs: the count stops, the record is cleared, go texts go to those already told (test).
- A braid with a limit pause and a hold: Go clears the hold only; the limit pause stays (test).
- A hold placed over a running limit pause: today `braid pause --hold` and `--programme` replace the limit record, so after Go the paused agents get no resume text (review of #415). Settle it: keep the limit record under the hold (as the board steerer already does), or send the go texts to the agents the limit pause reached (test).
- `goProgramme` (src/braids/holds.ts) defaults `planHeld` to false: the board's programme Go must work it out (or the function must), so a hold that exists only in the plan is released too (review of #415, test).

## Plan

The mockups were approved in 0086/A (noisy-window-y3af), so this builds frames 4 and 5 with the brief's corrections; no new proposal.

1. **The seam** (`src/board/deliver.ts`): `deliver(t3, root, thread, text)` sends one text by `t3 thread send` on standard input, up to 2 tries, and says whether it went and why not. The steerer's sends (hold, pause, PM summary, escalation) and the board's Go go through it; nothing else in the hold and go paths calls `t3 thread send`. 0080 replaces its body.
2. **Texts** (`src/board/steer.ts`), each starting `Hold from <the user | the PM | the coordinator>` or `Go from …`, so the count finds the board's last text:
   - worker or any recorded thread: `Hold from the user: braid 0001 is held (“<words>”; waits for <…>). Stop at a clean point: finish or undo the current step, commit and push, log a checkpoint, start nothing new, and end the turn with \`Held: <item> <head>\` as the last line. Until Go, note any wake and end the turn.` Signed in and stopped, it adds that the board stopped the turn and not to restart the stopped tasks.
   - coordinator: the same with `Held: 0001`, plus: start, launch and merge nothing, schedule nothing; the board has told its threads and sends Go.
   - PM: one text per PM thread naming the braids (and the programme), no reply needed.
   - Go: worker `Go from the user: braid 0001's hold is released. Continue <item> from your checkpoint.`; coordinator `… go on where you left off.`; PM one text naming the braids. When a limit pause stays under the hold: `… it stays paused for <provider> until its resume message; start nothing yet.`
3. **Targets**: `targetsOf(braid, null, …)` (every provider), the coordinator even when idle and nothing else works, and the PM: of the programme for a programme's hold, and of a PM-run braid for the user's braid hold (mockup 4, Q6). The thread that recorded the hold is left out. The PM is told, not counted.
4. **The steerer's hold step** acts on every hold record it hasn't acted on, signed in or not (signed out: texts only, no stop). One PM text per PM thread per refresh. A failed send is kept in `replies.failed` (the PM's too, which isn't counted). The count of `Held:` replies is the pause's count (unchanged).
5. **Limit under a hold** (failure mode): `holdBraid` and `holdProgramme` keep the replaced limit record inside the hold (`limit`, an additive field older readers ignore); `goBraid` and `goProgramme` put it back in the same locked write. So Go clears the hold only and the limit pause stays, resumed by the board's timer as before. This applies to `braid resume` too.
6. **Actions** (`src/board/holding.ts`, registered in `src/commands/board.ts`):
   - `hold` `{ braid | programme, words, waitsFor? }`: words required; refuses a Done or already held braid and a programme with no open braid; records with `who: user` and no thread through `holdBraid` / `holdProgramme`; the acting board is poked and sends.
   - `go` `{ braid | programme }`: clears through `goBraid` / `goProgramme` (`planHeld` worked out with `planHoldReads`, so a plan-only hold is released), then sends go texts by the seam to the targets that were told (not those whose send failed), the braid's coordinator and its PM. Replies `{ sent, failed }`; a failed send is shown in the dialog. A braid held only by its programme's plan is refused with the programme named.
   - `--demo`: the fake action answers both.
7. **The view** (`src/board/pause.ts`, `src/board/programme.ts`): a hold's `holding`: when the texts went, answered of total, the threads still working with links, the threads not told (send failed) and whether the texts went at all. The programme card gets the same summed over its tagged holds. No lane or card rule in `src/board/model.ts` changes (0086/D's Held lane already takes a hold at once), so there is no lane table.
8. **The page** (`web/src/App.tsx`): Hold (⏸, icon-only, tooltip) on cards in Needs You, To Review and Working with a thread, and on a card paused for a limit; the form (reason required, waits for optional). The Holding box on a held card. Go (▶) on a held card with one confirmation; on a braid held with its programme the dialog says so and offers the programme's Go. Programme card: Hold, Go and its holding line. "Go sent" stays on the card until a thread of it works again (kept in the page).
9. **Demo**: a braid held by you whose count runs (one thread still working, one not told) and a working programme with Hold.
10. **Tests** (`test/board-hold-go.test.ts`, and the existing hold tests updated): targets across providers; the texts; a `Held:` reply counted; a still-working thread listed with its link; a failed send shown and the hold still recorded; Go clears only that hold and sends go texts to those told; Go during the count; a limit under a hold stays after Go; a programme Hold records each open braid and tells the PM; a programme Go releases a plan-only hold; the seam is the only sender.
11. **Docs**: `docs/board.md` (actions, Stop before the words, Held), `docs/cli.md` (`braid resume` restores a limit pause), `docs/braids-format.md` (the `limit` field), `docs/decisions.md`.

## Completion

- [x] Hold with a reason and Go on a braid's card and on a programme card, as the approved mockups show
- [x] The hold is recorded through 0086/C and every working thread of the braid, its coordinator and (for a programme) the PM get the text by code through one seam; `Held:` replies are counted and who still works is shown
- [x] The failure modes above each have a regression test
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
- [x] The gate command from BRAID.md passes
- [x] report.md written: what changed, why, validation, anything open
