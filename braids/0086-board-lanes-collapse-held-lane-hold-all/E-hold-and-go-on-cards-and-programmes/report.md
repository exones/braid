What changed: the user holds a braid or a programme from the board with a reason, and lets it go with Go. The board tells every thread of it by code, counts their `Held:` replies and shows who still works, as 0086/A's approved frames 4 and 5 draw it.

- **One delivery seam**, `src/board/deliver.ts`: `deliver(t3, root, thread, text)` sends one text by `t3 thread send` (two tries) and says why when it fails. The steerer's sends (hold, pause, PM summary, escalation) and the board's Go go through it; 0080 replaces its body by an interrupt. A test checks that `steerer.ts`, `holding.ts` and `steer.ts` call no `t3 thread send` of their own.
- **Texts** (`src/board/steer.ts`): `holdText` per thread kind (`Hold from <the user | the PM | the coordinator>: braid 0001 is held (“…”; waits for …). Stop at a clean point: finish or undo the current step, commit and push, log a checkpoint, start nothing new, and end the turn with the line \`Held: <item> <head>\` … Until Go, note any wake and end the turn.`; the coordinator's also starts and merges nothing and ends with `Held: <number>`; signed in and stopped, it says not to restart the stopped tasks), `pmHoldText` (one per PM, names the braids and the programme), `goText` (continue from the checkpoint, or "stays paused for <provider> until its resume message" when a limit pause stays) and `pmGoText`.
- **Targets**: `holdTargets` is `targetsOf` on every provider, plus the coordinator even when idle and nothing else works. The PM is a target too, told but not counted: a programme's hold tells its programme's PM; a braid's hold tells the PM whose plan lists the braid (mockup 4, Q6). The thread that recorded the hold is left out.
- **The steerer's hold step** acts on every hold record it hasn't acted on, signed in or not. Signed out it sends the texts only; signed in it stops the working threads first, as 0080/E did. One PM text per PM thread per refresh. A failed send goes into `replies.failed`, the PM's too (the outcome counts only non-PM targets).
- **A limit pause under a hold**: `holdBraid` and `holdProgramme` keep a replaced limit record inside the hold (`limit`). `goBraid` and `goProgramme` put it back in the same locked write. So Go (and `braid resume <n>`) clears the hold only, and the limit pause stays until its own resume.
- **Actions** (`src/board/holding.ts`, registered in `src/commands/board.ts`; the acting board is poked after `hold`):
  - `hold` `{ braid | programme, words, waitsFor? }` records the user's hold with no thread of its own. It refuses an empty reason, a Done braid, a braid not on the board, one already held, a programme already held, and a programme with no open braid or whose every open braid has its own hold.
  - `go` `{ braid | programme }` clears the hold and sends the go texts through the seam to the threads that were told (not those whose send failed), the braid's coordinator and its PM. It replies with who was told and whose send failed. For a programme, `planHeld` is worked out with `planHoldReads`, so a hold that is only in the plan is released too. A braid held only by its programme's plan is refused with the programme named.
- **The view** (`src/board/pause.ts`): `holdingOf` gives when the texts went, answered of total, who still works (with links), who wasn't told, whether a PM was told, and a limit kept under the hold. It is on `HoldView.holding`. `holdingSum` gives the programme's total. `holdOnCard` is the card rule. `src/board/programme.ts` adds `held` (the programme's own hold: who, since, words, its braids) and `holding`.
- **The page** (`web/src/Hold.tsx`, `web/src/App.tsx`):
  - Hold (⏸, icon-only, tooltip) on cards in Needs You, To Review and Working that have a thread, and on a card paused for a limit. A small form: reason required, waits for optional.
  - The amber Holding box: answered of total, "Still working" with links, "Not told (send failed)", "not sent yet".
  - Go (▶) with one confirmation. On a braid held with its programme, the dialog says it releases this braid only and offers "Go for <programme>". A failed go send keeps the dialog open and names who wasn't told.
  - "Go sent at HH:MM to N threads" stays on the card until a thread of it works again (kept in the page, up to 15 min).
  - On the programme card: Hold, Go and the Holding box.
- **Demo**: 0001's hold is being counted (one reviewer answered, the coordinator and worker still work, a researcher not told, the PM told), and 0005's programme hold is settled. Every working programme card has Hold; ios-beta has Go.

Why: the P5 goal ("a Hold button with a reason, and Go, on a braid's card and on a programme; the board tells the coordinator or the PM"). It uses one mechanism for holds and limit pauses (the programme rules), and it settles two findings from the review of #415: the limit record lost under a hold, and `goProgramme`'s `planHeld`.

No lane or card rule in `src/board/model.ts` changed. 0086/D's Held lane already takes a hold at once, so no lane table is needed. The one new card rule, `holdOnCard`, is walked by a table test.

Validation:
- `test/board-hold-go.test.ts`, 14 tests, each from the brief:
  - targets across providers, with an idle coordinator and archived threads;
  - the texts;
  - Hold recorded as the user's, every thread and the PM told once, a `Held:` reply counted, still-working threads listed with links, and still listed after the count ends;
  - a failed send and T3 down: the hold is still recorded and the threads not told are listed;
  - Go clears only that hold and sends go texts to the threads told, the coordinator and the PM, not to a thread whose send failed;
  - Go while the count runs: nothing is counted after it;
  - a failed go text is in the reply;
  - a limit pause under a hold stays after Go and after `braid resume`;
  - a programme Hold records each open braid and tells the PM once, and its Go releases them;
  - a programme Go releases a plan-only hold;
  - a braid's Go on a programme hold releases that braid only;
  - the refusals;
  - the `holdOnCard` table;
  - the seam is the only sender.
- Updated to the new behaviour: `test/board-stop.test.ts` (a signed-out hold now sends its texts, with no stop; the new text wording) and two cases in `test/board-steer.test.ts` (a held braid gets its hold texts, still no pause text).
- Gate (`npm run verify`), run in four foreground batches because the full run is longer than one foreground command: docs gate passed; typecheck and build passed; tests 1061, pass 1060, skipped 1, fail 0 (about 18 min for the tests).
- The demo board (`braid board --demo --port 7931`, with HOME and the app folders in a temporary folder) was checked by hand: the Held lane with the Holding box, the Hold form, the Go dialog with the programme's Go, and the programme card's Go. Screens are in `~/.braid/artifacts/braid/0086/E-*.png`; two are in the docs.

Docs updated:
- `docs/board.md`: a new "Hold and Go" section; Paused/Held; the action list (nine actions); "Stop before the words": signed out, a hold now sends its texts, and "After a hold".
- `docs/cli.md`: `braid resume` puts back a limit pause kept under a hold.
- `docs/braids-format.md`: the hold's `targets`, `replies` and `limit`.
- `docs/decisions.md`: D0086.6.
- `README.md`, `docs/getting-started.md`, `docs/autonomy.md`: Hold and Go on the board.

Decisions:
- A hold is sent signed out too (texts only). 0080/E had it as a record only, but a hold that tells nobody doesn't hold, and the brief's targets come "by code". A CLI hold the board hasn't acted on is acted on now as well.
- The limit pause is kept under the hold (`limit` on the record), not reached by go texts: it keeps one record per braid, and the limit's own resume path does the rest. An older `braid` that clears such a hold loses the limit pause with it (noted in the format doc).
- The board's hold has no thread of its own (`thread: ""`), so the steerer tells every thread. A Hold needs a reason. Already-held braids and programmes are refused rather than overwritten.
- Go sends to the threads that were told, plus the coordinator and the PM, and not to the threads whose hold text failed.
- "Go sent" is kept in the page, not in a record: after Go the hold record is gone and there is no store for it.
- `--no-pause` sends no hold texts (the steerer doesn't run). The card then says "not sent yet".

Open: none. CI on the PR: see `gh pr checks`.

For later items:
- 0086/F (Hold all) can call `holdBraid` per braid with `who: user` and read `holdingSum` for its progress; the steerer sends and counts.
- 0086/H: the skills should say a hold text ends with `Held: <item> <head>` (a coordinator `Held: <number>`), that the board's Go is the release, and that a PM is told of a user's hold on its braids and of the Go.

Needs the user: none
