# 0204: Board clicks are instant and never lost

A click on the board is saved on this computer first, and the page goes on at once. The board then writes the record, pushes it and tells the agent behind the click, tries again by itself when something fails, and brings back what was refused with its reason.

| Strand | What it delivered | PR |
| --- | --- | --- |
| 0204/A | The outgoing list behind answers, acknowledgements, dismissals and snoozes: saved first, recorded once, tried again | #843 |
| 0204/B | The Outgoing line and its list with Retry now and Take back; what failed comes back with the answer kept | #845 |
| 0204/C | Queue, the order, To backlog, Hold, Release, Hold all and Go all go out the same way | #846 |
| 0204/D | Start and Merge show under way until T3 or GitHub shows them; a click no longer redraws the whole page | #852 |
| 0204/E | The docs as a whole | #853 |
| 0204/F | The tests leave no folder behind, which had turned CI red at random | #854 |
| 0204/G | A Merge that waits doesn't go out after a later Hold; added after the final PR's review | #856 |
| 0204/H | Take back stops a Merge or a Start during a try, and a Hold, Release, Go all or a programme's start shows from the click; added after the PM's live check | #858 |

**The PM's live check at b783823d** (a made-up project, a fake GitHub, a fake T3) didn't pass: a Take back on a card could be refused without a word while the Merge went out, and after a Hold or a Release the page showed nothing for 5.5 to 60 s. 0204/H fixes both. Its smaller findings are leftovers (2026-12-29-z95v, 2026-12-29-6czs, 2026-12-29-555o). What held: every click tried replied within 0.6 s, also with git, gh and T3 hanging; after 35 kills each click was on the record once; no Merge went out after a later Hold (4 of 4); one tap on the phone sent nothing; the data of the board on `main` opens.

**What still has to be tried**, because the tests and that check use a fake T3 and a fake GitHub:

1. One real Start of a braid: the card says "Starting", then the coordinator runs, once.
2. One real Merge of a PR that may be merged: the card says "Merging PR #n", the coordinator gets the message once, the PR merges.
3. An answer, a snooze and a Hold with its Release: the page goes on at once, and the board's log shows the reply times (the first Completion box asks for them). Before this braid a snooze took 8.5 s and an answer 3.7 s.
4. On a phone: tapping stays smooth while an answer goes out, and while a Merge waits to be merged.
5. The two fixes of 0204/H: Take back on a card while a try of a Merge and of a Start runs, and the page right after Hold, Release, Go all and a programme's start, also with git and gh hanging.

**Cases that don't hold.** No answer is lost in any of them. The second and third matter most: there a hold can end too early, or a Merge can go out under one.

- An agent can hear an answer twice, when the board stops or is killed just after T3 took the message (1 of 8 kills in the live check, and once at an orderly stop with a slow T3) or when T3's reply was lost. The record has the answer once. Decided, and in `docs/board.md`.
- A Release pressed after a Hold that the board has forgotten (a restart) can be refused; the braid stays held, and the click has to be made again.
- A hold made on another computer with a wrong clock, not on this board yet when the click came: with that clock behind, an older click can end the hold and a waiting Merge can go out; with it ahead, a newer click can be refused.
- Read in the code, not run: a programme made on another computer whose branch this computer never fetched can be held there, and a waiting Merge here still goes out (2026-12-29-umea). 0204/G's report says that such a hold is on the fetched record; that is wrong.
- Not proved: a Hold recorded in the moment between a Merge's two hold checks may be missed (2026-12-29-7f8n).
- A Start pressed after Hold and then Go, both still going out, is refused; pressing it again later works.
- Not proved, read in the code: when a Start's reply was lost, T3 fails to show one thread and that thread was renamed, a Retry by the user can start a second coordinator (2026-12-29-xee5).
- As before this braid: a Merge pressed on a braid that is already held goes out (2026-12-29-ap3l, the user's choice). A Hold pressed later stops a Merge that still waits, unless a Go has released that hold (0204/G).

"May have started" also shows when T3 isn't running: the board can't tell, asks nothing again by itself and keeps looking.

**Added to the approved mockups** (0204/B): "Drop it" on a card that came back with nothing to send again, and a second confirm, "Yes, change it", before an answer replaces somebody else's.

**Size:** 0204/A 2846 changed lines against 800 expected, 0204/C 4108 against 700, 0204/D about 2000 against 400, 0204/H 736 against 250. The goal and the boxes didn't grow; most of it is tests of crashes and of clicks that cross each other.

For later items: leftovers 2026-12-27-hq7p, 2026-12-28-c4bh, 2026-12-28-yrvl, 2026-12-29-cjmw, 2026-12-29-r3r1, 2026-12-29-sutr, 2026-12-29-xee5, 2026-12-29-ap3l, 2026-12-29-ozgi, 2026-12-29-rfq3, 2026-12-29-83h7, 2026-12-29-5xgd, 2026-12-29-rudh, 2026-12-29-broh, 2026-12-29-umea, 2026-12-29-7f8n, 2026-12-29-jjiu, 2026-12-29-z95v, 2026-12-29-6czs, 2026-12-29-555o, 2026-12-29-xjnp, 2026-12-29-y68q, 2026-12-29-6tss.

Needs the user:
- process: `test/board-hold-toasts.test.ts` is deleted, because the toasts it tested are gone from the page; the card says it instead (0204/C).
- process: CI's Windows machines run 11 of the 34 cases of `test/board-moves-pairs.test.ts` and 8 of the 148 of `test/board-moves-late.test.ts`, because git is slow there; Ubuntu runs all of them (0204/C).
- dependency: `happy-dom`, for tests only: the one test that counts the page's redraws needs a DOM (0204/D).

## Impact

- components: the board's server, its page and its notifier. The board's actions reply `{ ok, saved }` before the work; the page is their only caller. The `braid` commands behind the moves behave as before. `scripts/Test-Node.ps1` prints what a left folder holds. Handled in the strands.
- data: new files in `.braid/outgoing/` of the main checkout, each deleted once its click is out; a `Braid-Click:` line in the commits a click makes on `braid-records` and `pm/<slug>`; an `outgoing` key in `.braid/notified.json`; more owed goes in `.braid/hold-delivery.json`, in its old shape. The files on the record branches keep their format. The browser's `braid-sends` also stores `onRecord`; old entries load unchanged. `/api/all` has a new field `landed`.
- install: one new dev dependency, `happy-dom`; nothing in the package.
- upgrade: nothing to convert. The browser drops its own unconfirmed sends of the older page at the first load.
- docs: brought together in 0204/E.
- client communication: an answer shows as recorded at once and may come back later with a reason; the toasts after a move, a Hold or a Go are gone; one phone push when clicks haven't gone out for ten minutes. No skill change.

## Verified

- An action replies within 1 s while `git`, `gh` and `t3` never answer: timed in `test/board-outgoing.test.ts`; `test/board-moves-clicks.test.ts` shows that the moves reply with all three hanging, without timing it. Both failed on the code before their change (reports of 0204/A and 0204/C).
- A board killed after each step ends with the click once on the record: `test/board-outgoing-kill.test.ts` (7), `test/board-moves-kill.test.ts` (12), and for a Start `test/board-launch-clicks.test.ts`; a Merge is covered there by the test of a lost reply, which takes the same look-up, not by a kill. With the look-ups switched off the kill tests fail.
- What fails comes back with the answer kept, the reason and Retry: `test/board-outgoing-page.test.ts` (16), and the screenshots in the folders of 0204/B, 0204/C and 0204/D.
- A waiting Merge isn't sent after a later Hold, nor while the holds can't be read, but for the cases above: `test/board-launch-clicks.test.ts` (31, report of 0204/G).
- An older click never ends a later hold, but for the clock case above: `test/board-moves-late.test.ts` (148 cases), `test/board-moves-pairs.test.ts` (34).
- A Take back during a try stops the Merge or the Start, and a refused one is said on the card: `test/board-take-back.test.ts` (8), `test/board-click-shows.test.ts` (5). The page is never without a sign after Hold, Release, Go all and a programme's start: the same file, `test/board-hold-landed.test.ts` (14) and the pictures in 0204/H's folder. Each fix's tests failed on the code before it, but for the page's own copy of a released Hold, which wasn't run there.
- CI on the last code, fb992382: all 13 checks green on the second attempt; in the first, one test of older code failed on Windows (2026-12-29-xjnp, not explained).
- CI on 0204/G's code, d9f84386: `verify (ubuntu-latest)`, `verify (windows-latest)` and the other tests green; the macOS first run was cancelled, no machine was free. `main` had nothing newer when this was written.
- Every strand had an independent review with nothing blocking at the end; the links are in the braid's log.

## Assumed or not checked

- not checked: a real Start and a real Merge, and the reply times on the installed board (above; owner: the PM).
- not checked: 0204/H's two fixes in a running board; its pictures use a page whose requests are faked (owner: the PM's checker).
- not checked: a real phone, a browser whose store is full, two real tabs, dragging in a real browser, a hold sent to real agents.
- not checked: stopping the real board service in the middle of a step; inferred that the click goes out at the next start, as after a kill.
- assumed: the new tests fail on `main` as they did on the code each strand started from; only that was run.
- known: another Ubuntu leak, older than this braid, can still turn CI red at random (2026-12-29-rfq3).
