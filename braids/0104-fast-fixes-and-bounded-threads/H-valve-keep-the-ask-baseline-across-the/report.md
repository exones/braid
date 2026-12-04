# Report: 0104/H Valve: keep the ask baseline across the notice gate

## What changed

- `src/board/valve.ts`: the first reading of an ask (trigger, baseline hand-off, `asked` time) is kept per thread in an in-memory map from the first attempt. It ends only when the record is written, a restart or fresh session is seen, or 30 minutes pass. While it lives and the thread is at a safe moment, the ask is made again whatever the trigger says (the thread answering the ask turns the cache trigger off), so the gate's "sent" is consumed and the record written with the first values. A refresh where the thread is running, an agent runs, a request is open or the usage read is missing keeps it.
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

- The new tests fail before the fix and pass after: `node --test test/board-valve.test.ts` on a36674de's valve.ts: 26 pass, 3 fail (the cache cases); on b89ca5f0's: 22 pass, 7 fail (all); with the fix: 29 pass, 0 fail. Seven paths through `noticeGate` (src/board/notices.ts): size idle, running, open request, agent; cache running then idle with recent activity, idle right after delivery, usage read missing.
- Gate: `npm run verify` exit 0, 405 tests, 405 pass, 0 fail, 243 s.

## Assumed or not checked

- assumed: the live board behaves as the test's gate does; the PM re-checks live.
- inferred: gate states: a failed delivery or a dropped queue (window open) keeps the entry and the ask is made again at each safe refresh; after 30 minutes without a record the entry expires. A delivery the gate lost for more than 10 minutes sends a second ask (the gate's existing behaviour); not tested.
