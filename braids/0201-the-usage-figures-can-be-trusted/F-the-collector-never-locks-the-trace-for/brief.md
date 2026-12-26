---
id: '0201/F'
title: "The collector never locks the trace for seconds"
status: Planned
labels: ["kind:story", "tier:M", "experiment"]
dependencies: ['0201/B']
order: 25
---

## Goal

No launch, title or event is lost because the trace's own collector holds the database: a collect holds the write lock only for a moment.

Expected size: about 260 lines in 5 files, half of it tests.

## Background

Found in 0201/A (Every thread counts for its own programme): `collectMessages` costs every stored message again in one write transaction at each collect, every 5 minutes. On a copy of a real database (22,428 messages) that took about 8.7 s, and other writers give up after 5 s (`BUSY_MS`). Inferred, not caught in the act: this is why launch and title records were lost. 0201/A keeps those now; events (holds, asks, CI waits) are still lost, which makes the flow times wrong.

## Start here

- `src/trace/messages.ts`: `collectMessages`, `costOf`, and what 0201/B (The ratio, usage by role and wake cost say what they mean) changed about them.
- `src/trace/claims.ts` (`threadsOf`, `claimsOf`) and the `meta` entry `receiver_sessions` that `src/trace/messages.ts` writes, both from 0201/B.
- `src/commands/trace.ts` (`collect`: its order and transactions), `src/trace/db.ts` (`BUSY_MS`, `locked`), `src/trace/record.ts` (`writeKept`).

## Change

- Measure first which steps of a collect hold the write lock, and how long, on a copy.
- Cost only the messages that can still change (their run is open, or new calls joined it), and compute before taking the write lock. If another step holds it for long, shorten it too.
- Build the list of receivers' sessions (`receiver_sessions`) before taking the write lock, where that is easy. It adds about 50 ms under the lock, 230 ms the first time.
- A `receiver_sessions` value that is valid JSON of the wrong shape is ignored and written anew, instead of failing every message collect.
- Sibling threads: `claims.ts` joins thread rows that share a session, and on a copy 413 such keys held several T3 threads, 17 of them with mixed roles (review of #819). Find out whether a message to one of them claims calls of another. If it does, fix it in `claims.ts`; if it doesn't, the report says why.
- Shared: `collectMessages`, used by `braid trace collect` and the board's ticker.

## Already decided

- The stored figures stay equal to what a full costing gives. Since 0201/B the page and `braid stats` no longer read these columns (`woken_*`), only `braid stats sql` can. If no longer writing them is clearly simpler, stop and propose it: it is stored data, so the user decides.
- `receiver_sessions` stays an entry of `meta` (the user, 2026-12-26, windy-zebra-7ypg). It is rebuilt from T3's data at each collect and can be dropped without loss.
- No schema change, no longer wait for other commands, and events are not kept in a file: with a short lock they needn't be.
- Nothing in the repository, the PR or a request names another project, its client, its programmes, a local path or a host: "another project", "programme X".
- **The real trace database is read-only for you.** Run your build only with `HOME` and `USERPROFILE` pointing at a scratch folder. For a trial, copy the database there with one `VACUUM INTO` over a read-only connection, and delete the copy at the end.

## Out of scope

- The Codex and T3 collectors' missing calls (an inbox entry).

## Plan

1. Measure the lock times per step on a copy: a probe that tries to write (what another writer sees) and a preload that times each transaction by its caller. The base build shows where the time goes.
2. `collectMessages`: read everything and compute every cost before the write lock (one query per receiver, then sums in memory), and write under it only the rows that differ. Any other step that holds the lock for 1 s or more is shortened the same way.
3. `receiver_sessions`: built before the lock; a value of the wrong shape is ignored and written anew.
4. Sibling threads: find on the copy whether a message claims the calls another T3 thread ran; fix in `claims.ts` if it does.
5. Tests in `test/trace-messages.test.ts` (and one in `test/trace-figures.test.ts`), docs, report; the lock times last, in a quiet moment agreed with the PM.
## Completion

- [ ] A collect with nothing new, and one with an hour of new calls, hold the write lock for under 1 s at a time
  Proof: on a copy of the real database, the longest write lock per collect before and after, three runs each with the spread, same copy and same new data. The known bad case: the code before this change, about 8.7 s.
- [x] Every message row has the same cost as a full costing gives
  Proof: on that copy, all rows compared, 0 different; and a test with a run that is still open, one that ends later and one that gets late calls.
- [x] A message to one T3 thread never claims the calls of another
  Proof: on that copy, for the study's seven days, the number of calls claimed across two T3 threads, before and after (0 after); a test with two T3 threads whose rows share a session, or, if it can't happen, the reason with the query that shows it.
- [x] A damaged `receiver_sessions` entry doesn't stop a collect
  Proof: a test with a value of the wrong shape; it fails on the code before.
- [x] An event written during a collect is stored
  Proof: a test with a writer beside a collect over enough messages to fail on the code before.
- [ ] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the type check's output in report.md's Verified section; CI runs the suites on the PR.
- [ ] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
