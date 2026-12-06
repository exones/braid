---
id: '0132/I'
title: "braid stats reads nothing while tracing is off"
status: To Do
labels: ["kind:task", "tier:S"]
dependencies: []
order: 25
---

## Goal

Fix strand for the blocking finding on the first increment's early PR into main (#495, review https://github.com/exones/braid/pull/495#issuecomment-7445787180): after `braid trace off`, `braid stats` and `braid stats sql` still open the trace database. 0132/A's promise and `docs/cli.md` ("off, no command opens or creates the database") say they must not; the board's Metrics page already refuses.

Expected size: about 40 lines in 3 files.

## Start here

- `src/commands/stats.ts`: `databasePath` uses `readTrace`, which returns the setting also when `enabled` is false (`braid trace off` keeps `trace.json` with `enabled: false`).
- `src/trace/config.ts`: `traceOn` is the check every writer uses; `src/board/metrics.ts` shows how the board refuses.
- `test/stats.test.ts`: the existing off case (no `trace.json`).

## Change

- `src/commands/stats.ts`: refuse with the existing "Tracing is off" message and exit 1 when tracing is off, both for no `trace.json` and for `enabled: false`, for `braid stats` and `braid stats sql`, without opening the database.
- `test/stats.test.ts`: the case after `braid trace off` (database file present, `enabled: false`): exit 1, the message, and the database file unchanged (size and mtime, or no `-wal`/`-shm` created).

## Already decided

- Off means braid behaves as before and no command opens the database (D0132.1). `braid trace status` may still read the setting file; it is the command that reports the state.
- No schema change: the trace schema stays version 1 (migration 2 belongs to 0135).

## Out of scope

- Any other behaviour of `braid stats` or the board.

## Completion

- [x] With tracing turned off by `braid trace off`, `braid stats` and `braid stats sql` print the "Tracing is off" message, exit 1 and don't open the database
  Proof: the new test fails at the braid branch's current head (c1a07f51) and passes after the change.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.

## Plan

- `databasePath` in `src/commands/stats.ts` uses `traceOn` (the writers' check) instead of `readTrace`, so a missing file and `enabled: false` both give the "Tracing is off" message, exit 1, before any open.
- New test: `braid trace off` state with the database present; `braid stats` and `stats sql` exit 1 and the database file's size, mtime and folder listing are unchanged.
