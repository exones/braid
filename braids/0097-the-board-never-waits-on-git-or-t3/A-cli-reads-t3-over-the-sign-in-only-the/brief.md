---
id: '0097/A'
title: "CLI reads T3 over the sign-in, only the item, and stops at its limit"
status: Planned
labels: ["kind:story", "tier:M"]
dependencies: []
order: 10
---

## Goal

When braid is signed in to T3, `braid accept`, `next`, `start`, `launch`, `drop`, `status` and the pause commands read T3 over the sign-in (MCP) as the board does, not with `t3 thread list` (50 s here, 131 s in a big project). The commands that decide on one item read only that item's threads. A read that hits its limit makes no further T3 call. Leftovers f9y0, sqmn and pruw.

Expected size: about 350 lines in 7 files.

## Start here

- The braid's [background.md](../background.md): the T3 list times and which commands use which path.
- `src/commands/coordinate.ts`: `t3Reach`, `withinLimit`, `readAgents` (0175: accept reads only its item, two tries), and the `readT3` calls of `next`, `start`, `launch`, `drop`, `status`.
- `src/board/t3.ts`: `readT3`, `T3Options` (`only`, `tally`, `callMs`), `snapshotOf` (the one snapshot shape both paths build).
- `src/board/t3-mcp.ts`: the board's signed-in read (`listLive`, `listEvery`, the per-thread `t3_thread_read {limit: 1}`), and `src/t3/live.ts`: `signedInThreads` and `signedInLive`, how a CLI command already uses the stored sign-in (`braid clean`).
- `src/commands/pauses.ts`: its `readT3` calls. `src/board/timeout.ts`: 0186's `SLOW_CALL_TIMEOUT_MS`.
- Leftovers f9y0 and sqmn (texts in the braid's background.md).

## Change

- One signed-in snapshot read for the CLI, built on `snapshotOf` and the MCP calls the board already uses: live list plus a `t3_thread_read` only for the threads the command needs; `null` (fall back to the CLI read) when `access: cli`, signed out, refused or unanswered.
- `accept`, `next`, `start`, `launch`, `drop`, `status` and the pause commands use it first; the CLI read with 0186's limits stays the fallback.
- `next`, `start`, `launch` and `drop` read only the item's threads, as `accept` does since 0175 (sqmn).
- A try that hits the limit is cancelled (an `AbortSignal` through the runner and the MCP client): no `t3` process or MCP call starts after it. The refusal names the part that didn't finish (the list, the shows, or the PR checks) (f9y0).
- The stale comment on `readItem` that still says the read is project-wide for every other command (pruw).
- Tests: call counts through the `T3Runner` seam and a fake MCP client, signed in and not; nothing starts after the limit.
- Shared: `readT3`'s options in `src/board/t3.ts` (used by the board's CLI fallback, `clean`, `pauses`, `held-moves`) and `src/board/t3-mcp.ts`'s list helpers (used by the board).

## Already decided

- No change to the T3 snapshot's shape or to the board's signed-in read loop (`boardT3`): the CLI reuses the pieces.
- The CLI path and 0186's limits stay as the fallback; no new command or setting.
- 0097/B (braid clean ends in seconds) builds on the cancellable read: it starts after this strand merges.

## Out of scope

- `braid clean` (0097/B); the board's own reads (0097/D).

## Completion

- [x] Signed in, `braid accept`, `next`, `start` and `status` in this repository read T3 in under 10 s on the busy machine, where the CLI read took 50 s; the same commands work signed out through the CLI
  Proof: a readiness table (signed in or not, CPU load, the project's thread count) and each command's wall time, signed in, in this repository and, read-only (`braid status`, `braid next` without starting), in the big other project (131 s list today); a test with a fake MCP client shows the CLI runner is not called when signed in, and is called when the client fails.
- [x] `next`, `start`, `launch` and `drop` read only the item's threads
  Proof: a test counts the thread reads for a project with threads of other items and shows only the item's are read; it fails with the project-wide read.
- [x] After the limit no T3 call starts, and the refusal names the part that didn't finish
  Proof: a test with a runner that never answers counts the calls started after the limit (0), and checks the reason for a stalled list, stalled shows and stalled PR checks; it fails without the cancel.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.

## Plan

1. `src/t3/read.ts`: `readSnapshot` = one signed-in snapshot read built on `snapshotOf` (live list, the project's own list, a `t3_thread_read` only for a thread that works); null on `access: cli`, signed out, refused, unanswered or cancelled, then `readT3` with the `t3` command line as before. Its own 20 s budget, every MCP call checks the signal first.
2. A cancel signal through `T3Options`, the `T3Runner` (execFile `signal`), the MCP client and `cachedT3`; `withinLimit` aborts at the limit, so nothing starts after it.
3. `T3Tally` gains the PR-check step and `listed` is set when the list answers, so the refusal names the list, the PR checks or the shows (f9y0).
4. Scope: `only` may be a braid and its strands; `next`, `start`, `launch`, `drop` read only their braid's threads (sqmn); the pause commands and `status` use the signed-in read, project-wide.
5. Tests in `test/t3-cli-signed-read.test.ts`; docs `docs/cli.md`, `docs/board.md`; pruw comment on `readItem`.
