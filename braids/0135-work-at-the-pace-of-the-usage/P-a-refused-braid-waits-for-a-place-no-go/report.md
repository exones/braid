# 0135/P: A refused braid waits for a place

## What changed and why

With `braid pace on`, a braid refused for a strand beside one at work was told it may go on, given out by the take without a place, refused again, and so on (the review of #834, finding 1; reproduced by the live check).

- `nextStart`: a braid in the line needs a place while it has a strand to start, also beside an item at work. So the plain take, `braid queue --take <number>` and the board's wake treat it as waiting, and it gets the "a place is free" turn. With no strand to start, finishing still needs no place.
- `braid launch` now counts an item whose start is on the record, with no worker recorded, as started before, as the take does. It was refused without a place although the take gave it out.
- With `braid pace on`, a worker's relaunch of an item that goes on passes the line: without this, the strand still at work could not be relaunched while its braid waited for a place for another strand (review of #835). The braid keeps its position and its wait; a hold still refuses; a strand not started is still refused. Such a relaunch also leaves the braid's "a place is free" turn alone (`claimPlace`); before, it dropped the turn, so the place was no longer kept and the PM could be told twice. A relaunch of a braid not in the line is as before.
- No new stored field. `shadow` and `off` are unchanged.
- The cost: the record doesn't say why a braid is in the line. One put there by hand to finish an item while it has another strand to start waits for a place; a message to a running thread still needs none.
- One existing assertion in `test/pace-gate.test.ts` changed: it expected "needs none" for a Planned strand beside one at work, which is the fault. It now expects that for a strand that waits for the one at work.

## Docs

- Updated: `docs/cli.md` ("Waiting for a place"), `docs/decisions.md` (D0135.13).
- Unchanged, still true: `docs/board.md`, `docs/autonomy.md`, `README.md`, `docs/getting-started.md`, the help text, the other internal docs. The braid skill's `limits.md` "No free place" is true through the code now.

For later items:
- A braid whose brief says Planned while one of its strands is Done: the live check saw the board name it as next while `braid queue --take` gave another. `waitersOf` (`src/board/queuewake.ts`) and `progressOf` (the take's "started first") seem to judge "started" differently (inferred, not checked here; neither line is touched).
- Strands of one braid on different provider accounts: the take and the board judge only the first strand to start (say provider X, free), while the coordinator may launch another one (provider Y, full). That launch is refused, the braid goes back in the line and can be given out again. The same when the first one is a quiet Working strand on another account. From reading the code in the review of #835, not run.
- A strand moved back to Planned or Backlog (or a Done one whose branch is left) that has a worker on record and work in the last 24 hours passes the line at `braid launch` and needs no place, while the take treats a Planned one as a strand to start: the launch's "goes on" test doesn't look at the item's status, as `nextStart` does. Outside the line the launch already behaved so. From reading the code in the review of #835, not run.
- A Working strand quiet for 24 hours whose PR only waits for the user's merge counts as a strand to start in `nextStart`, so a braid in line to finish another strand waits for a place because of it. From reading the code in the review of #835, not run.

Needs the user: none

## Impact

- components: the `braid` CLI (`queue --take`, `launch --role worker`) and the board's queue wake, only with the pace `on`.

## Verified

- The new tests fail on the code before the change: `launch.test.ts` with the old `taken.ts` and `launch.ts`, 44 pass and 3 fail (the take gives `0001` with no place free, in both cases; the start-on-record relaunch exits 4).
- They pass after it: `braid gate -- npm run test -- test/launch.test.ts` 50 pass, 0 fail; `test/pace-gate.test.ts` 12 pass; `test/queue-take-wake.test.ts` 20 pass, unchanged.
- Refused, take (plain and by number), board tick, place free, one message, take, launch, marked and unmarked: `launch.test.ts`, "a refused braid waits for a place".
- The strand at work is relaunched from the line, marked and unmarked; refused with a hold and with `shadow` and `off`: `launch.test.ts`, "the strand at work is relaunched".
- Nothing but an item that goes on passes the line: with `&& goesOn(...)` removed from the built `launch.js`, `launch.test.ts` fails 2 tests ("the strand at work is relaunched", both cases: `Missing expected rejection`), 48 pass.
- The turn survives a relaunch from the line, and the take still gets the place: `launch.test.ts`, "a relaunch from the line leaves the braid's turn"; it failed before the change to `claimPlace` (turns `[]`). `test/pace-goes-back.test.ts` 24 pass.
- Finishing never waits from the line: `launch.test.ts`, "finishing never waits"; after an answer: `queue-take-wake.test.ts`, unchanged.
- `shadow` and `off`: `launch.test.ts`, "with the pace only measuring or off, a braid in the line".
- Worker gate: `braid gate` (`npm run typecheck`), exit 0.

## Assumed or not checked

- assumed: the whole suite on both systems; CI runs it.
- assumed: the running board was not tried with this build; the board's messages are tested through `queueWaker` with a fake T3.
