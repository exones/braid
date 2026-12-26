# 0135/P: A refused braid waits for a place

## What changed and why

With `braid pace on`, a braid refused for a strand beside one at work was told it may go on, given out by the take without a place, refused again, and so on (the review of #834, finding 1; reproduced by the live check).

- `nextStart`: a braid in the line needs a place while it has a strand to start, also beside an item at work. So the plain take, `braid queue --take <number>` and the board's wake treat it as waiting, and it gets the "a place is free" turn. With no strand to start, finishing still needs no place.
- `braid launch` now counts an item whose start is on the record, with no worker recorded, as started before, as the take does. It was refused without a place although the take gave it out.
- No new stored field. `shadow` and `off` are unchanged.
- The cost: the record doesn't say why a braid is in the line. One put there by hand to finish an item while it has another strand to start waits for a place; a message to a running thread still needs none.
- One existing assertion in `test/pace-gate.test.ts` changed: it expected "needs none" for a Planned strand beside one at work, which is the fault. It now expects that for a strand that waits for the one at work.

## Docs

- Updated: `docs/cli.md` ("Waiting for a place"), `docs/decisions.md` (D0135.11).
- Unchanged, still true: `docs/board.md`, `docs/autonomy.md`, `README.md`, `docs/getting-started.md`, the help text, the other internal docs. The braid skill's `limits.md` "No free place" is true through the code now.

For later items:
- A braid whose brief says Planned while one of its strands is Done: the live check saw the board name it as next while `braid queue --take` gave another. `waitersOf` (`src/board/queuewake.ts`) and `progressOf` (the take's "started first") seem to judge "started" differently (inferred, not checked here; neither line is touched).

Needs the user: none

## Impact

- components: the `braid` CLI (`queue --take`, `launch --role worker`) and the board's queue wake, only with the pace `on`.

## Verified

- The new tests fail on the code before the change: `launch.test.ts` with the old `taken.ts` and `launch.ts`, 44 pass and 3 fail (the take gives `0001` with no place free, in both cases; the start-on-record relaunch exits 4).
- They pass after it: `braid gate -- npm run test -- test/launch.test.ts` 47 pass, 0 fail; `test/pace-gate.test.ts` 12 pass; `test/queue-take-wake.test.ts` 20 pass, unchanged.
- Refused, take (plain and by number), board tick, place free, one message, take, launch, marked and unmarked: `launch.test.ts`, "a refused braid waits for a place".
- Finishing never waits from the line: `launch.test.ts`, "finishing never waits"; after an answer: `queue-take-wake.test.ts`, unchanged.
- `shadow` and `off`: `launch.test.ts`, "with the pace only measuring or off, a braid in the line".
- Worker gate: `braid gate` (`npm run typecheck`), exit 0.

## Assumed or not checked

- assumed: the whole suite on both systems; CI runs it.
- assumed: the running board was not tried with this build; the board's messages are tested through `queueWaker` with a fake T3.
