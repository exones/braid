---
id: '0175'
title: "braid accept reads T3 within its limit in big projects"
status: Planned
labels: ["kind:story", "tier:S", "sprinter"]
dependencies: []
delivery: epic
---

## Goal

`braid accept` refuses in projects with many threads: "T3 could not be read (T3 didn't answer within 60 s), so a running worker can't be ruled out; nothing changed". On 2026-12-17, in a larger project, it refused every try for three items (a strand with 1 worker, 2 reviewers and several runner children; another strand; a fast-lane story), for more than 15 minutes, while T3's own tool calls stayed fast. After this story, `braid accept` gets its T3 answer in such a project, and when it still can't, it says how long the read took.

Expected size: about 80–150 lines in 3–4 files, tests included.

## Start here

- `src/commands/done.ts` around line 460 (`read(root, number, "accept", …)`) and line 274: the refusal.
- `src/commands/coordinate.ts`: `T3_LIMIT_MS` (60 s for the whole read), `withinLimit`, and the read that `accept` uses.
- `src/board/t3.ts`: `readFresh` (`t3 thread list --project`, then `snapshotOf`), the `pool`s that run `t3 thread show` for every running thread of the project, every recorded reviewer/worker/sprinter record and every PM checker record, `CALL_TIMEOUT_MS` (30 s a call).
- Measured on this machine: one `t3 thread list --project <main checkout> --json` took 12 s, then 24 s within an hour (braid repo); the other project reported 17.8 s. One `t3 thread show` took 5.6 s.

## Change

- `accept` only needs to know whether an agent of this item runs. Read only what that needs: the thread list, and `thread show` only for the threads and records of this item (not every record and running thread of the project). Keep the full read for `braid status` and the board.
- Retry the T3 read once before refusing.
- The refusal names how long the read took and which part didn't finish (the list, or n of m shows).
- Shared: the read in `coordinate.ts`/`t3.ts` is used by `braid status`, `braid clean` and the board: their behaviour stays the same.

## Already decided

- The user chose a fast-lane fix (2026-12-17, gentle-bucket-6yhl), over a merge by hand or waiting.
- `accept` still refuses when T3 can't be read at all or an agent of the item runs: never accept on a guess.
- No flag that skips the T3 check.

## Out of scope

- Making `t3 thread list` itself faster (T3's code).
- Using the board service's read or T3's MCP read path instead of the CLI (a later item if needed; note it under "For later items").

## Completion

- [x] `braid accept` on an item reads T3 only for that item's threads and records, and passes the running-worker check when the project has many other recorded and running threads
  Proof: a new test with a fake T3 runner that answers the list in 20 s (fake clock or delayed promise) and has 30 records of other items each slow to show: accept's read finishes within the limit and asks `thread show` only for the item's own; the same test fails before the change.
- [x] A running agent of the item is still found, and an unreadable T3 still refuses
  Proof: existing accept tests pass; a new test where the item's worker runs refuses as before.
- [x] One retry, and the refusal names the read time and the part that didn't finish
  Proof: a test with a T3 that times out twice shows the message with the time and the part; one that times out once then answers accepts.
- [x] `braid status`, `braid clean` and the board read T3 as before
  Proof: their existing tests pass unchanged.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.

## Plan

- `src/board/t3.ts`: an `only` item key narrows the read: `thread show` only for running threads not titled for another item (or as a steering thread) and for that item's records; no PM checkers. A tally counts the shows planned and answered.
- `src/commands/coordinate.ts`: `Sources.agentsOf` makes `read` use the narrow read with one retry, names the time and the unfinished part, and commits no alarms from the partial read. `src/commands/done.ts` sets it.
- Tests in `test/done-accept-t3.test.ts`.
