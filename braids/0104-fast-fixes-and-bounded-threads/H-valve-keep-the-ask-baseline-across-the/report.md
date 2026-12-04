# Report: 0104/H Valve: keep the ask baseline across the notice gate

## What changed

- `src/board/valve.ts`: the first reading of an ask (baseline hand-off and `asked` time) is kept per thread in an in-memory map until the record is written or the ask is no longer wanted (or 10 minutes pass, the notice gate's memory). The record's `handoff` and `asked` are those first values.
- `test/board-valve.test.ts`: a test through the real `noticeGate`: refresh 1 is `queued` and delivered at its end, the thread writes its hand-off, refresh 2 gets "sent" from memory; the record holds the earlier baseline and the thread restarts, not "missing".
- `docs/board.md`: one sentence.

## Why

Confirmed in the code: the notice gate answers `queued` on the first call and the valve recorded nothing but still read the baseline and time; the delivery came at the end of that refresh and the next refresh's ask was answered "sent" without a send. Only then was the record written, with a baseline read after the thread had written its hand-off.

## Validation

See Verified. Docs updated: docs/board.md. No other doc is affected.

## Open

- The gate's suggested set ran (31 of 104 files); nothing added or dropped.
- Review bot comments: none yet.

For later items: none

Needs the user: none

## Impact

`valve()` keeps one in-memory map per board; no signature change. No users outside the board. none other.

## Verified

- The new test fails before the fix and passes after: `node --test test/board-valve.test.ts` on the old `src/board/valve.ts` (stashed, rebuilt): 22 pass, 1 fail (the new test); with the fix: 23 pass, 0 fail. The test uses `noticeGate` from `src/board/notices.ts`.
- Gate: `npm run verify` exit 0, 399 tests, 399 pass, 0 fail, 243 s.

## Assumed or not checked

- assumed: the live board behaves as the test's gate does; the PM re-checks live.
