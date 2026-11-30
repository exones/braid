What changed: the user holds a braid or a programme from the board with a reason, and lets it go with Go. The board tells every thread of it by code, counts their `Held:` replies and shows who still works, as 0086/A's approved frames 4 and 5 draw it.

- **One delivery seam**, `src/board/deliver.ts`: `deliver(t3, root, thread, text, tries)` sends one text by `t3 thread send` on standard input (two tries by default) and says why when it fails. These go through it: the steerer's sends (hold, pause, PM summary, escalation), the board's Go, and the limit-resume texts and asks in `src/board/resume.ts` (one try per refresh, as before). 0080 replaces its body by an interrupt. A test scans all of `src/` for `thread send` and fails on any caller not on its named list. The list is the seam plus the merge message, the wake, the reminder and the nudge, which send other messages.
- **Texts** (`src/board/steer.ts`):
  - `holdText` per thread kind: `Hold from <the user | the PM | the coordinator>: braid 0001 is held (“…”; waits for …). Stop at a clean point: finish or undo the current step, commit and push, log a checkpoint, start nothing new, and end the turn with the line \`Held: <item> <head>\` … Until Go, note any wake and end the turn.` The coordinator's also starts and merges nothing and ends with `Held: <number>`. Signed in and stopped, it says not to restart the stopped tasks.
  - `pmHoldText`: one per PM, naming the braids and the programme.
  - `goText`: continue from the checkpoint, or "stays paused for <provider> until its resume message".
  - `pmGoText`: names the braids, and says which of them stays paused for a limit.
- **Targets**: `holdTargets` is `targetsOf` on every provider, plus the coordinator even when idle and nothing else works. The PM is a target too, told but not counted: a programme's hold tells its programme's PM; a braid's hold tells the PM whose plan lists the braid (mockup 4, Q6). The thread that recorded the hold is left out.
- **The steerer's hold step** acts on every hold record it hasn't acted on, signed in or not. Signed out it sends the texts only; signed in it stops the working threads first, as 0080/E did. One PM text per PM thread per refresh.
  - While T3 isn't read (down, or the read failed), a hold is left unacted, because its targets aren't known. The card says "not sent yet", and the first refresh that reads T3 sends it.
  - Before each send the record is read again. Once Go has cleared it, no further hold text starts, the PM's included.
  - One rule after every hold send (first pass, retry, the PM's too): when the send returns, the record is read again. If the braid has no hold any more, because Go came while the send ran or between its two tries, the thread is sent its go text. So a hold text that arrives after the Go is never the last word. A limit pause the Go put back keeps its own threads waiting (`limitReaches`). With a newer hold recorded, nothing more is sent.
  - A failed send goes into `replies.failed`, the PM's too (the outcome counts only non-PM targets). It is sent again at each refresh while the hold lasts. A counted thread reached late opens the count again from that send.
  - A thread leaves `failed` as its retry goes and comes back only if the send fails, so a Go pressed meanwhile counts it as told and sends it a go text.
  - A send reported failed that did arrive is repeated at each refresh; that is accepted, since a hold text twice is harmless. An archived thread is dropped from `failed`.
  - The PM's retry is one text naming its braids, as the first send was.
- **A limit pause under a hold**: `holdBraid` and `holdProgramme` keep a replaced limit record inside the hold (`limit`). `goBraid` and `goProgramme` put it back in the same locked write. So Go (and `braid resume <n>`) clears the hold only, and the limit pause stays until its own resume.
  - Only the threads that resume will still reach are told they stay paused. `limitReaches` gives them: a board record's agents not yet in its `resumed`, or a `braid pause --provider` record's pausing thread. The others, on other providers or already resumed, get the plain go text.
  - The PM's go text says which braid stays paused.
- **One hold record, under the lock**: `holdBraid` writes through `editPauses`. The same hold again is `unchanged` and keeps the board's targets and replies, so nothing is sent twice. With `refuseHeld` (the board's Hold), a braid that already has a hold is refused inside the lock; `holdProgramme` refuses the same way for a programme already held. Two Holds at once can't overwrite each other.
- **Actions** (`src/board/holding.ts`, registered in `src/commands/board.ts`; the acting board is poked after `hold`):
  - `hold` `{ braid | programme, words, waitsFor? }` records the user's hold with no thread of its own. It refuses an empty reason, a Done braid, a braid not on the board, one already held, a programme already held, and a programme with no open braid or whose every open braid has its own hold.
  - `go` `{ braid | programme }` clears the hold and sends the go texts through the seam to the hold's targets (not those whose send failed), the braid's coordinator and its PM. It replies with who was told and whose send failed. For a programme, `planHeld` is worked out with `planHoldReads`, so a hold that is only in the plan is released too. A braid held only by its programme's plan is refused with the programme named.
- **The view** (`src/board/pause.ts`): `holdingOf` gives when the texts went, answered of total, who still works (with links), who wasn't told, whether a PM was told, and a limit kept under the hold. It is on `HoldView.holding`. `holdingSum` gives the programme's total. `holdOnCard` is the card rule. `src/board/programme.ts` adds `held` (the programme's own hold: who, since, words, its braids) and `holding`.
- **The page** (`web/src/Hold.tsx`, `web/src/App.tsx`):
  - Hold (⏸, icon-only, tooltip) on cards in Needs You, To Review and Working that have a thread, and on a card paused for a limit. A small form: reason required, waits for optional. Enter does nothing while a Hold is being sent.
  - The amber Holding box: answered of total, "Still working" with links, "Not told (send failed, tried again at each refresh)", "not sent yet".
  - Go (▶) with one confirmation. On a braid held with its programme, the dialog says it releases this braid only and offers "Go for <programme>". A failed go send keeps the dialog open and names who wasn't told.
  - "Go sent at HH:MM to N threads" stays on the card until a thread of it works again (kept in the page, up to 15 min). A Go with failed sends stays an hour and names who wasn't told.
  - On the programme card: Hold, Go and the Holding box.
- **Demo**: 0001's hold is being counted (one reviewer answered, the coordinator and worker still work, a researcher not told, the PM told), and 0005's programme hold is settled. Every working programme card has Hold; ios-beta has Go.

Why: the P5 goal ("a Hold button with a reason, and Go, on a braid's card and on a programme; the board tells the coordinator or the PM"). It uses one mechanism for holds and limit pauses (the programme rules), and it settles two findings from the review of #415: the limit record lost under a hold, and `goProgramme`'s `planHeld`.

No lane or card rule in `src/board/model.ts` changed. 0086/D's Held lane already takes a hold at once, so no lane table is needed. The one new card rule, `holdOnCard`, is walked by a table test.

Validation:
- `test/board-hold-go.test.ts`, 21 tests:
  - targets across providers, with an idle coordinator and archived threads;
  - the texts;
  - Hold recorded as the user's, every thread and the PM told once, a `Held:` reply counted, still-working threads listed with links, and still listed after the count ends;
  - a failed send: the hold is still recorded and the threads not told are listed;
  - T3 down at the refresh: the hold stays unacted and goes out at the first refresh that reads T3;
  - a failed send is tried again at each refresh, and a thread reached late is counted;
  - Go clears only that hold and sends go texts to the hold's targets, the coordinator and the PM, not to a thread whose send failed;
  - Go while the count runs: nothing is counted after it;
  - Go while the hold texts are still going out: no hold text after it, the PM's neither;
  - a failed go text is in the reply;
  - a limit pause under a hold stays after Go and after `braid resume`. With a claude limit, a codex worker and a cursor reviewer, only the limit's thread is told to wait, and the PM is told which braid stays paused;
  - two Holds at once: one is refused and the reason of the one that was fulfilled stays (either may win the lock); the same `braid pause --hold` again changes and sends nothing;
  - Go pressed while a failed hold text is being retried: every thread that got a hold text gets a go text, and no hold text goes out after the record is gone;
  - Go over a half-done limit resume: an agent the resume already reached gets the plain go;
  - the PM's retry is one text naming its braids;
  - a second hold after `Held:`, Go and a failed send is still sent: an earlier hold's `Held:` line doesn't count for it;
  - Go while a hold send runs: once the send returns, the thread gets its go text after the hold;
  - Go between a hold send's two tries: the second try's hold is followed by the go text;
  - a programme Hold records each open braid and tells the PM once, and its Go releases them;
  - a programme Go releases a plan-only hold;
  - a braid's Go on a programme hold releases that braid only;
  - the refusals;
  - the `holdOnCard` table;
  - the seam is the only sender of hold, go, pause and resume texts in all of `src/`.
- Updated to the new behaviour:
  - `test/board-stop.test.ts`: a signed-out hold now sends its texts, with no stop; the new text wording.
  - Two cases in `test/board-steer.test.ts`: a held braid gets its hold texts, still no pause text.
  - The resume helpers in `test/board-steer.test.ts` and `test/board-acting.test.ts`: a resume text now goes on standard input through the seam, so they tell it apart by its words.
- The reviewer's repro script (`~/.braid/artifacts/braid/0086/E-review-repro.mjs`), run on this head:
  - A: 0 sends while T3 is down, 3 once it is back;
  - B: plain go to the codex worker and the cursor reviewer;
  - C: no hold text after the Go;
  - D: the same hold again is `unchanged`, with no new sends;
  - E: the second Hold is refused.
- The second repro script (`~/.braid/artifacts/braid/0086/E-review2-repro.mjs`), run on this head:
  - 1: the worker and the reviewer each get one hold text and one go text;
  - 2: the coordinator and the worker, already resumed, get the plain go;
  - 3: 2 hold texts to the thread over 10 refreshes (the first send's two tries), none after;
  - 4: one PM retry text naming both braids.

  Case 1: the reviewer's late hold text is now followed by a second go text. Case 3: 20 texts over 10 refreshes, the accepted cost of a send reported failed that did arrive.
- The third repro script (`~/.braid/artifacts/braid/0086/E-review3-repro.mjs`), run on this head:
  - A: the worker receives Hold, then Go;
  - B: the second hold is delivered to the worker;
  - C: the reviewer receives Go, Hold, Go, so its last text is the go text.
- The first repro script, run on this head: all five cases still fixed; the coordinator's late hold is followed by a second go text.
- The new tests of round 3, and the updated "still going out" test, fail with the source of 345495c7 and pass at this head.
- Gate (`npm run verify`), run in four foreground batches because the full run is longer than one foreground command: docs gate passed; typecheck and build passed; tests 1071, pass 1070, skipped 1, fail 0.
  - One run of the focused tests under load failed `board-acting` "two projects on one provider account" (`pausing` where `paused` was expected). It passed alone twice at this head and once at the earlier head, and in the gate batch. It is load-flaky and not touched here.
- The demo board (`braid board --demo --port 7931`, with HOME and the app folders in a temporary folder) was checked by hand: the Held lane with the Holding box, the Hold form, the Go dialog with the programme's Go, and the programme card's Go. Screens are in `~/.braid/artifacts/braid/0086/E-*.png`; two are in the docs.

Docs updated:
- `docs/board.md`: a new "Hold and Go" section (T3 down, retries, Go after a send, the lock, Go over a limit); Paused/Held; the action list (nine actions); "Stop before the words": signed out, a hold now sends its texts, and "After a hold".
- `docs/cli.md`: `braid pause --hold` (the board sends it signed out too; a limit pause is kept under it), `braid pause --programme`, and `braid resume`, which puts back a limit pause kept under a hold.
- The CLI help in `src/cli.ts` (`pause --hold`).
- `docs/braids-format.md`: the hold's `targets`, `replies` and `limit`.
- `docs/decisions.md`: D0086.6.
- `README.md`, `docs/getting-started.md`, `docs/autonomy.md`: Hold and Go on the board.

Decisions:
- A hold is sent signed out too (texts only). 0080/E had it as a record only, but a hold that tells nobody doesn't hold, and the brief's targets come "by code". A CLI hold the board hasn't acted on is acted on now as well.
- The limit pause is kept under the hold (`limit` on the record), not reached by go texts: it keeps one record per braid, and the limit's own resume path does the rest. An older `braid` that clears such a hold loses the limit pause with it (noted in the format doc).
- The board's hold has no thread of its own (`thread: ""`), so the steerer tells every thread. A Hold needs a reason. Already-held braids and programmes are refused rather than overwritten, also under the lock.
- Go sends to the hold's targets except those whose hold text failed, plus the coordinator and the PM. A thread whose hold text hadn't gone out yet when Go came only hears that it is free.
- A failed hold send is retried at each refresh with no give-up, as a failed resume is (0074/D).
- "Go sent" is kept in the page, not in a record: after Go the hold record is gone and there is no store for it.
- `--no-pause` sends no hold texts (the steerer doesn't run). The card then says "not sent yet".

Review round 1 (comment 7268592003, at 32953b00): blocking findings 1 to 4 and suggestions 5 and 6 are fixed, each with a test (see Validation). Also taken from the suggestions:
- the same `braid pause --hold` again changes and sends nothing;
- a failed Go send stays visible on the card;
- Enter is guarded while a Hold is being sent;
- the stale comments are fixed.

The other suggestions are under For later items.

Review round 2 (comment 7269227554, at 27e14a65), each fixed with a test that fails without it:
- the Windows CI failure in "two Holds at once" (the test assumed which call wins the lock);
- a Go during a retry stranding threads;
- a hold over a half-done limit resume.

Also fixed:
- the PM's retry is one text;
- an archived thread is dropped from `failed`;
- the "Go sent" line's wording for a Go with failed sends.

Open: none. CI on the PR: see `gh pr checks`.

Review round 3 (comment 7269856016, at 345495c7), a small round the PM allowed (green-turtle-i2hh, A):
- the `Held:` check before a retry (`heldAnswered`) is removed, with its half of the test and its line in `docs/board.md`;
- the one rule above (a go text after any hold send that returns once the hold is gone) is added, with tests for a Go during a send and a Go between the two tries.

For later items:
- On Windows, a rename of `pauses.json.<pid>.tmp` to `pauses.json` can fail with EPERM under load (`writePauses`, `src/braids/pauses.ts`, no retry). The reviewer saw it in 3 of 66 local runs of `test/board-hold-go.test.ts`. If it hits the write that puts a thread back into `failed`, that thread isn't retried. A short rename retry would cover it (the third review, noted by the coordinator).
- 0086/F (Hold all) can call `holdBraid` per braid with `who: user` and `refuseHeld`, and read `holdingSum` for its progress; the steerer sends and counts.
- 0086/H: the skills should say a hold text ends with `Held: <item> <head>` (a coordinator `Held: <number>`), that the board's Go is the release, and that a PM is told of a user's hold on its braids and of the Go.
- After the 10-minute count, a late `Held:` line is never read. The card keeps a thread under "Still working" until Go, and also one that stopped without the line (review suggestion).
- A hold placed while a limit pause still counts puts that limit back as `pausing` on Go, and it may settle at once and escalate (review suggestion, unverified).
- A PM asked to resume a limit pause just before a hold isn't asked again after Go (review suggestion, unverified).

Needs the user: none
