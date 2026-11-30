What changed: one Hold all, from the board's header and from the CLI, holds every working braid, shows who still works, and Go all lets go only of what it held. As frame 6 of 0086/A's mockups. It is 0086/E's Hold and Go over many braids: the same record, reader, texts, seam, count and `sendGo`. No new sender or count.

- **Late threads** (added by the PM, `src/board/steerer.ts`): a thread that starts on a held braid after its texts went (worker, any recorded thread, coordinator), under Hold all, a card's or a programme's hold, joins the targets at the next refresh as one not reached yet, so E's retry sends it its text (with its follow-up go check) and reopens the count. Once a target, never again until a new hold.
- **The record** (`src/braids/pauses.ts`, `holds.ts`): a hold made by Hold all has an extra `all` field (when it was pressed). `holdAll` writes one per braid in one locked write and leaves a braid that already has a hold; a limit record goes under it. `goAll` releases only records with `all` and puts a kept limit pause back (user Q7).
- **Which braids** (`src/board/holdall.ts`): not Done, and an item In Progress or a running thread. One with a recorded hold keeps it and gets Hold all as its second holder; its threads already told get no new text.
- **A braid held only by its plan** (`hold:` / `state: held`; the PM's choice): its running threads are told with Hold all's text and counted ("All held" waits for them), but Hold all isn't its holder. The record Hold all writes only tracks whom it told; the plan still holding it is worked out when read (`planHeldOf`), no new stored field. While the plan holds it, nothing sends it a go text (Go all, a card's Go, `braid resume`, a Go during a send); Go all removes the record and the plan's hold stays. The progress view and Go all's dialog show it as held by the plan. If the plan stops holding it while Hold all is on, Go all releases it like any other.
- **A throw during the first send** (a hold-file write) leaves `sending` on, so the next refresh sends to every unanswered thread.
- **Board**: a header button; a confirm with the reason and the projects; a progress view per project (asked, answered `Held:`, still working with links, sends failed); a banner; Go all with one confirmation. `hold` and `go` take `{ all: true }` per project. Start is off in a project while its Hold all is on.
- **"All held"** only when T3 was read, every hold text went (none in flight or failed) and T3 shows no running thread of those braids. Signed in, the board looks at T3's live list at every refresh while a Hold all is on (`live` on the record), so a delegated child counts however old the stop; an unrenewed look that saw threads reads unknown.
- **Shape (second fix round): one record per braid, one list of `targets`, `replies` and `live`; up to two holders.** The reviewer's simpler shape, within the approved fields: the record's own fields are one holder, `heldAll` is Hold all's identity only (no delivery state of its own). Releasing a holder removes only it; go texts go when the last goes, to every target the record had. A holder joining a Hold all sends no second hold text; the PM it brings is told. A `sending` left by a stopped send is repaired at the next refresh: every unanswered target is sent again. I kept the flag (approved) and didn't derive it from timestamps. A `sending` seen at the start of the hold step is usually left over, but not always: two boards can act on one repository for a while (the repository's lease is renewed only at a tick's start and lapses after 90 s), so a second board can take over mid-send and resend a live one. The harm is only duplicate hold texts, which the code already accepts.
- **CLI**: `braid pause --all --hold "<words>" [--waits-for] [--thread] [--by]` records in this repository (the running board sends and counts); `braid resume --all-holds` releases and sends the go texts through E's `sendGo`.
- **An unreadable `.braid/pauses.json`** (added by the PM) is "unknown", never "no hold". Reads that decide a go text or a release take the pauses lock (`knownPauses`). The board sends no go or resume text and leaves that project alone (no pause, resume, wake, reminder, nudge); Go, Go all, Hold all, Resume now, `braid pause` and `braid resume` refuse and say why; no write goes over the file; `braid start` and `braid accept` treat the braid as held; every open card and a banner carry the mark. The next readable refresh goes on as usual.

Why: idea b1yb (a hold that didn't hold) and P5's goal.

Validation:
- `test/board-hold-all.test.ts`, 28 tests: which braids; Hold all over two projects with child threads and an older hold; the progress states (answered, still working, failed, held, T3 down, not sent yet); Go all with an older hold and a kept limit pause; no resume, wake or nudge and Start off; the two CLI commands; a file damaged during a hold send sends no go text; Go, Go all, Hold all and the resumes refusing three kinds of damaged file, the marks, and the next readable refresh; a file damaged between two go texts; for Hold all and for a card's Hold, threads that start after the sends are told at the next refresh, once, with a failed send retried, counted, a new coordinator too, and again on a new hold (both fail without the fix); from the review of ffc7ec8e: a signed-in delegated child blocks "All held" past 10 minutes and after quick replies, and an unrenewed look is unknown; failed or in-flight sends are not held; a programme Hold and `braid pause --hold` over Hold all survive Go all, and Hold all survives their release. The reviewer's probes `F-review-probe.mjs`, `F-review-probe-10min.mjs` and `F-review2-probe.mjs` show all findings gone. From the review of 10ac303d: both release orders with Hold all first and with the programme first (no go text before the last release, then one to every thread ever told, an idle worker and a late reviewer included); a joined hold keeps a delegated child blocking "All held"; a `sending` left by a stopped board or a mid-send programme Hold doesn't stick. From the review of 7a9ea4c2 (comment 7275245165; a third round the PM allowed, tiny-lantern-elq4): from the board and from the CLI, a braid held only by a plan is not taken over and Go all sends its threads nothing; `F-review3-probe.mjs` R1 sends nothing.
- `test/pauses.test.ts`: one case changed on purpose: a pause over a damaged file used to rewrite it and now refuses.
- Gate at fe5f4e33: docs gate, typecheck and build passed; 1099 tests, 1098 pass, 1 skipped, 0 fail, over the 97 `test/*.test.ts` files in foreground chunks under the 10-minute limit, one at a time.
- Screens from the demo board's projects, with a Hold all put on `api` by `~/.braid/artifacts/braid/0086/F-screens.mjs` (HOME and app folders in a temporary folder on C:): `F-hold-all-confirm.png`, `F-hold-all-banner.png`, `F-hold-all-progress.png`, `F-all-held.png`, `F-go-all-confirm.png`, `F-unreadable.png` in the same folder; three are in the docs. Not checked: a real T3, a phone width.

Docs updated: `docs/board.md` (new "Hold all" and "An unreadable hold file", Paused, Start), `docs/cli.md` (the two commands, the unreadable file), `docs/braids-format.md` (`all`, unreadable), `docs/decisions.md` (D0086.7), `README.md`, `docs/getting-started.md`, the CLI help.

Decisions:
- Stored fields, all optional and additive, the set the PM approved (steady-camel-acxz): `all`, `heldAll` (now the second holder's identity only), `live`, `replies.sending`.
- An additive `all` field marks Hold all's records; older versions ignore it. Approved by the PM (thirsty-anchor-vzz1, A).
- "All held" needs nothing running, whatever the replies say (the goal and frame 6; the Change line's "or" read that way).
- A braid paused for a limit is held too, so it can't resume by itself during the restart. Confirmed by the PM: a hold outlives a limit.
- Unreadable includes a single unreadable record: writing over the file would drop that hold.
- While the file is unreadable only a send loop already under way goes on (holding is the safe direction); retries and late threads wait for a readable file.
- The CLI's Hold all records only, as `braid pause --hold` does.

Size: about 700 lines of product code and 330 of tests, against 350 expected: the PM's added rule and the page's four views.

Open:
- Signed in to T3, a late thread isn't stopped first; its text queues behind its turn.
- A thread T3 doesn't show to the board's read (an unrecorded delegated child) gets no text; it stops with its parent only when the board stopped the parent.
- The board's Hold all takes its braid list from the last read (up to 30 s old).

Review of ffc7ec8e (comment 7272200636): the three findings are fixed, and so is the suggestion about `markReleased` reading an unreadable file. The other suggestions are below.

Review of 10ac303d (comment 7272963565): the three findings and the Q5, card-dialog and docs suggestions are fixed.

Review of 7a9ea4c2: the two blocking findings (plan-only holds, the help text) and the confirm dialog's wording are fixed; nothing else was changed in this round.

Review of 7022b08b (comment 7280761098; a fourth round the PM allowed, polite-potato-ig9w): the lost first send is fixed, D0086.7 names which held braids Hold all takes as a second holder, and plan-held braids' threads are now told (the PM's choice). Tests for the failed write (the reviewer's recipe) and for plan-held braids from the board and the CLI, a card's Go and a Go during a send; each fails without its fix. `F-review4-probe.mjs`: every thread is told. `F-review3-probe.mjs` R1: the braid is now taken for telling, and no go text goes.

For later items:
- The confirm counts leave out the braids already held that Hold all would also hold: with only held braids it reads "0 braids to hold" and "Hold all (0 threads)" (review of 7a9ea4c2).
- Go all's "Stays held" says "by a hold given since" also for holds given before the press (review of 7a9ea4c2).
- `docs/board.md` says a card's Go clears the hold and sends a go text, without the exception where Hold all holds the braid too (review of 7a9ea4c2).
- If the last look saw nothing and T3's live list then keeps failing, the state stays "All held" (review).
- The unreadable-file check before marking a plan hold released has no test (review).
- "All held" ignores a project with no snapshot, and uses the old snapshot of one whose latest read failed (review).
- Go all also releases records of braids that are Done by now; the dialog doesn't list them and their threads get a go text (review).
- Inbox Promote still starts a coordinator in a project while its Hold all is on (review).
- Leftover 2026-11-30-wtxa: point 1 is done here; points 2 to 5 stay.
- Reads that only display, and the reminder and nudge, don't take the pauses lock; on Windows a read during the file's rename can see no file (E's fourth review, case K).
- 0086/H: skills that run `braid pause` or `braid resume` should stop and tell the user when it says the hold file is unreadable.

Needs the user: none
