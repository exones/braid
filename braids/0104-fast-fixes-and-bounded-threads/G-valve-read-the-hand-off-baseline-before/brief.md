---
id: '0104/G'
title: "Valve: read the hand-off baseline before the ask"
status: To Do
labels: ["kind:task", "tier:S"]
dependencies: []
order: 70
---

## Goal

The size valve restarts a thread whose hand-off was written right after the board's ask. Today the board reads the baseline hand-off only after `t3 thread send` returns, so a fast thread's new hand-off becomes the baseline, is never seen as newer, and the card says "hand-off missing" though it exists (the PM's live check of #480 at 89a50598).

Expected size: about 40 lines in 2 files.

## Start here

- `src/board/valve.ts`: the `step.do === "ask"` branch of the board step (reads `handoffs.pm`/`handoffs.coordinator` after the send), `isNewer`, `MISSING_AFTER_MS`, `stepOf`, `freshElsewhere`.
- `test/board-valve.test.ts`: how the step is tested with a fake `t3` and fake hand-off lookups.

## Change

- `src/board/valve.ts`: read the baseline hand-off (the newest at the ask) before the send, and record `asked` as the time taken just before the send.
- If cheap: a thread restarted fresh by the valve isn't asked again by the cache trigger until it has had a turn since the restart (a fresh session whose starting context is already over `handoff-context` would otherwise be asked again after the idle time). If not cheap, say so in report.md and leave it as a leftover.
- `test/board-valve.test.ts`: a regression test where the fake hand-off lookup returns a newer file once the send has happened (the thread writes its hand-off during the send); the valve must restart, not mark missing.

## Already decided

- A fix strand for the final PR (the skill's "Fixes"); the PM re-checks only the valve live.
- Shared: none outside the board.

## Out of scope

- `braid times` showing "handover +18m" with no launch record (a leftover).
- Any other valve behaviour, the defaults, docs beyond a line if the order of the ask is described.

## Plan

- `valve.ts`: in the ask branch read the newest hand-off, then take `asked` from an injectable `clock` (default: the refresh time), then send, then record both.
- Test: the fake send makes a newer hand-off appear; the valve must restart, not mark missing.
- Re-ask guard: `cacheOn` already ignores a context read before the last fresh session; a guard for a fresh session that starts over the limit needs a stored starting context, which is more than this item, so it goes to the report as a leftover.
- Docs: one sentence in docs/board.md on the order.

## Completion

- [x] A hand-off written during or right after the ask is seen as newer and the thread is restarted; `asked` is the time before the send
  Proof: the new regression test fails on the code before the fix (shown in the log or report) and passes after; the existing board-valve tests pass.
- [x] The fresh-session re-ask guard is added with a test, or report.md says why not
  Proof: a test that a restarted thread over `handoff-context` isn't asked again before a turn since the restart; or the report's reason.
- [x] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
