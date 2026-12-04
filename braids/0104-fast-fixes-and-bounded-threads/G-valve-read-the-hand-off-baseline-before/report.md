# Report: 0104/G Valve: read the hand-off baseline before the ask

## What changed

- `src/board/valve.ts`: the ask branch reads the newest hand-off (the baseline) and takes the `asked` time before `t3 thread send`, and records both after it. A new optional `clock` option supplies the time (default: the wall clock, read just before the send).
- `test/board-valve.test.ts`: regression test where the thread writes its hand-off during the send; the valve restarts and doesn't mark it missing. The rig gets a `duringSend` hook and a `clock`.
- `docs/board.md`: one sentence on the order.

## Why

A fast thread committed its hand-off 5 s after the ask. The board read "the newest hand-off" after the send returned, recorded that new file as the baseline, so `isNewer` never accepted it and the card said "hand-off missing". `asked` was also recorded as the refresh time, not the send time.

## Validation

See Verified. Docs updated: docs/board.md (the order of baseline, time and send). No other doc is affected.

## Open

- The fresh-session re-ask guard is not added. `cacheOn` already ignores a context read before the last fresh session, but the resume message is itself a turn, so telling a fresh session that starts over `handoff-context` from one that grew past it needs a stored starting context (a new record field). Left as a leftover.
- The gate's suggested set (31 of 104 files) ran; nothing added or dropped: the other files only import the valve.

For later items: the fresh-session re-ask guard above.

Needs the user: none

## Impact

`ValveOptions` gets an optional `clock`; its only user is the board's `valve(...)` caller in `src/commands/board.ts`, which doesn't pass it, so there `asked` is now the wall clock at the send (not the refresh time) and the baseline is read before it. none other.

## Verified

- The new test fails before the fix and passes after: log entry "Measured" (2026-12-04); before: 20 pass, 1 fail; after: `node --test test/board-valve.test.ts` 22 pass, 0 fail (incl. a test that without a clock `asked` is the wall clock, not the refresh time).
- Gate: `npm run verify` exit 0, 397 tests, 397 pass, 0 fail, 4m9s (output in the artifacts folder of the braid, `G-gate.log`).

## Assumed or not checked

- assumed: the live board behaves as the test's fake send does (the thread writes during the send); the PM re-checks the valve live.
