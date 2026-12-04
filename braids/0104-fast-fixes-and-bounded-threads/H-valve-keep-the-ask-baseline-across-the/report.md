# Report: 0104/H Valve: keep the ask baseline across the notice gate

## What changed

- `src/board/valve.ts`: the first reading of an ask (baseline hand-off and `asked` time) is kept per thread in an in-memory map until the record is written, the thread passed on, it is over the trigger for certain (a safe moment, count and usage known, no trigger on) or 30 minutes pass. A refresh where the thread is running, an agent runs, a request is open or the usage read is missing keeps it. The record's `handoff` and `asked` are those first values.
- `test/board-valve.test.ts`: tests (five paths between delivery and "sent": idle, thread running, open request, an agent running, usage read missing) through the real `noticeGate`: refresh 1 is `queued` and delivered at its end, the thread writes its hand-off, refresh 2 gets "sent" from memory; the record holds the earlier baseline and the thread restarts, not "missing".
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

- The new tests fail before the fix and pass after: `node --test test/board-valve.test.ts` on 4b85e1a1's valve.ts: 23 pass, 4 fail (running, open request, agent, usage missing); on b89ca5f0's: 22 pass, 5 fail (all five); with the fix: 27 pass, 0 fail. They use `noticeGate` from `src/board/notices.ts`.
- Gate: `npm run verify` exit 0, 403 tests, 403 pass, 0 fail, 248 s.

## Assumed or not checked

- assumed: the live board behaves as the test's gate does; the PM re-checks live.
- inferred: a gate delivery that fails keeps the entry (only a record, passing on, trigger off for certain, or 30 minutes drop it); not a separate test.
