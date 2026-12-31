`addReading` (`src/pace/speed.ts`) no longer starts measuring anew when a reading is exactly 1 point under the last one with the same reset: the kept value stays and the last run is extended to the reading's time, with no event. So the measured hours add up and the curve, speed and forecast stay. A fall of 2 points or more, another reset and a clock set back behave as before. `pace.json`'s format is unchanged.

Docs: `docs/cli.md` (the speed) says the new rule; `docs/decisions.md` gains D0219.1; `docs/board.md` was searched and names no drop rule (its "after a reset the speed is measured anew" stays true). The panel's note "the reading fell from X% to Y% with no reset" is still right: it is only written for a fall of 2 or more.

Decisions: D0219.1 records the PM's "one point" (2026-12-30).
For later items: none
Needs the user: none

## Impact

- components: the board's pace (Provider limits panel, places, decision log): fewer `reading-drop` events. `addReading` has one caller, `src/pace/read.ts` (search: `addReading` in `src` and `test`). The pause at the threshold reads the reading itself and is unchanged.
- docs: `docs/cli.md`, `docs/decisions.md`.

## Verified

- A one-point fall keeps the runs, hours and next step, and a real fall or new reset still starts anew: `test/pace.test.ts`, `braid gate -- npm run test -- test/pace.test.ts` after `npm run build`: 21 tests, 21 pass, 0 fail.
- The new tests fail on the old code: the same command with the tests added and `speed.ts` unchanged: 21 tests, 19 pass, 2 fail (both new tests).
- The worker gate (`npm run typecheck`): `braid gate`, exit 0.

## Assumed or not checked

- assumed: the rest of the suite passes; CI runs it.
- assumed: every reading that goes down at a step does so by 1 point, from the PM's look at the decision log in the brief; not measured again here.