# 0135/M: What holds a place once launches wait

## What changed

- **2 hours.** An item holds a place while an agent or a check runs for it, and for 2 hours after its last work (`QUIET_MS`). `STALE_MS` stays 24 hours for the stale mark and for "goes on without a free place".
- **An answer is work.** An answered request of the item or its braid, and a wait met or past its time, count from that moment, in the count and for a relaunch, a take and a queue wake. A withdrawn or dismissed request, an acknowledged look and the line's own record don't.
- **Work this computer can't see.** A Working item with a start on the record and no launch record or T3 thread here counts for 24 hours after its last sign.
- **The board says why.** The panel and `braid pace` show "Paused, holds no place: …" with what each item waits for and for how long, and "overbooked by N, because X came back. Nobody is stopped." when returning items take the count over the places.
- **Overbooking is recorded** in `shadow` and `on`: `overbooked` and `overbooked-end` rows in the decision log's existing columns, and one line in `braid pace` for the last 7 days.
- **Small.** The panel no longer says that this board acts and that none does; the used percent is rounded as T3's usage panel rounds it (88.66 reads 89).
- `pace.json` keeps version 1 and gets the three fields the user approved (calm-muffin-1bk0, "A. Add the three fields"): `since` and `why` on a quiet item, `back` on a taken one. They hold a time and a fixed word or an id, never a request's text.

Why: once a launch without a free place waits (0135/J), the count decides who waits, so it has to say who really holds a place.

Size: the brief expected about 500 lines in 18 files, half of them tests. The change in `src`, `web`, `test` and `docs` is about 620 changed lines in 26 files, about half of them tests.

## Pictures

Demo data, `braid board --demo --demo-pace shadow`.

- [Desktop](screens/panel-desktop.png)
- [Phone: overbooked](screens/panel-phone-overbooked.png)
- [Phone: paused](screens/panel-phone-paused.png)

## Validation

- `braid gate` (typecheck) passes.
- One test file at a time on this computer, all pass: pace-work 10, pace-tick 39, board-pace 11, board-pace-ui 7, pace-gate 12, pace 19, launch 40, queue-take-wake 20, board-acting 4, board-pace-read 1.
- CI on the first push (53690033) was red on Ubuntu with one test that still expected the 24-hour words; it is fixed here. CI on the final head is the proof.

## Docs

Updated: `docs/cli.md`, `docs/board.md`, `docs/decisions.md` (D0135.8, D0135.9), the help of `braid pace` (`src/cli.ts`). `docs/cli.md` also describes the new `pace.json` fields and log events. Unchanged, nothing untrue: `README.md`, `docs/getting-started.md`, `docs/autonomy.md`, `docs/development.md`, `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md`.

Files 0202 may also change: `docs/cli.md`, `docs/board.md`, `docs/decisions.md`. `src/braids/requests.ts` and the request commands are not touched.

For later items:

- 0135/K (one order over Working and Queued): the cards can use `quiet[].since` and `why` to mark a paused item.

Needs the user: none

## Impact

- components: the count behind the places (`takenIn`, used by the pace's tick), "goes on without a free place" (`workedLately`, `goingOn`: `braid launch`, `braid queue --take`, the queue wake; `rg -n "takenIn\(|workedLately\(|goingOn\(" src`), the board's limits panel and `braid pace` with its `--json`.
- data: `~/.braid/pace.json` keeps version 1 with the three optional fields; a file without them loads as before, an odd value reads as not known, and older code ignores them. The decision log gets two new `event` words; no migration.
- upgrade: a number of places stored from the old count stays; the rule corrects it.
- docs: the pace in `docs/cli.md` and `docs/board.md`, D0135.8, D0135.9, the `braid pace` help.

## Verified

- The worker gate passes: `braid gate` ran `npm run typecheck` (CLI with tests, and the page), exit 0, no errors. It runs no tests.
- 2 hours, answers as work, work with no agent here, rounding, the acting sentence, the paused and overbooked words: `test/pace-work.test.ts`, 10 passed.
- The tests fail on the old code: log, `Measured:` 2026-12-26 (pace-work 9 of 10 fail on 33d188fa; the new launch and take tests fail there).
- A relaunch goes ahead and a new item is refused with every place taken, also overbooked: `test/launch.test.ts` 40 passed, `test/queue-take-wake.test.ts` 20 passed.
- Overbooking over a pause, a return and its end, a new item not counted, the 7-day line, a version 4 database unchanged, an old or odd `pace.json`: `test/pace-tick.test.ts`, 39 passed.
- The panel on desktop and at 390 px: the pictures above.

## Assumed or not checked

- not checked: the tests of the final head on Windows and Ubuntu; CI is the proof.
- not checked: the count and the overbooking rows on the real projects; the running board is not to be touched, for the live check.
- inferred: on the old code the panel read 88 for 88.66 (its chart printed the floored value); the old-code run fails there only because the rounding function is new.
- not covered: an agent on another computer that works more than 24 hours without a commit, event or log entry reads as not started.
