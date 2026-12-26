---
id: '0201/F'
title: "The collector never locks the trace for seconds"
status: Planned
labels: ["kind:story", "tier:M"]
dependencies: ['0201/B']
order: 25
---

## Goal

No launch, title or event is lost because the trace's own collector holds the database: a collect holds the write lock only for a moment.

Expected size: about 200 lines in 4 files, half of it tests.

## Background

Found in 0201/A (Every thread counts for its own programme): `collectMessages` costs every stored message again in one write transaction at each collect, every 5 minutes. On a copy of a real database (22,428 messages) that took about 8.7 s, and other writers give up after 5 s (`BUSY_MS`). Inferred, not caught in the act: this is why launch and title records were lost. 0201/A keeps those now; events (holds, asks, CI waits) are still lost, which makes the flow times wrong.

## Start here

- `src/trace/messages.ts`: `collectMessages`, `costOf`, and what 0201/B (The ratio, usage by role and wake cost say what they mean) changed about them.
- `src/commands/trace.ts` (`collect`: its order and transactions), `src/trace/db.ts` (`BUSY_MS`, `locked`), `src/trace/record.ts` (`writeKept`).

## Change

- Measure first which steps of a collect hold the write lock, and how long, on a copy.
- Cost only the messages that can still change (their run is open, or new calls joined it), and compute before taking the write lock. If another step holds it for long, shorten it too.
- Shared: `collectMessages`, used by `braid trace collect` and the board's ticker.

## Already decided

- The stored figures stay equal to what a full costing gives.
- No schema change, no longer wait for other commands, and events are not kept in a file: with a short lock they needn't be.
- Nothing in the repository, the PR or a request names another project, its client, its programmes, a local path or a host: "another project", "programme X".
- **The real trace database is read-only for you.** Run your build only with `HOME` and `USERPROFILE` pointing at a scratch folder. For a trial, copy the database there with one `VACUUM INTO` over a read-only connection, and delete the copy at the end.

## Out of scope

- The Codex and T3 collectors' missing calls (an inbox entry).

## Completion

- [ ] A collect with nothing new, and one with an hour of new calls, hold the write lock for under 1 s at a time
  Proof: on a copy of the real database, the longest write lock per collect before and after, three runs each with the spread, same copy and same new data. The known bad case: the code before this change, about 8.7 s.
- [ ] Every message row has the same cost as a full costing gives
  Proof: on that copy, all rows compared, 0 different; and a test with a run that is still open, one that ends later and one that gets late calls.
- [ ] An event written during a collect is stored
  Proof: a test with a writer beside a collect over enough messages to fail on the code before.
- [ ] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [ ] The worker gate from BRAID.md passes
  Proof: the type check's output in report.md's Verified section; CI runs the suites on the PR.
- [ ] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
