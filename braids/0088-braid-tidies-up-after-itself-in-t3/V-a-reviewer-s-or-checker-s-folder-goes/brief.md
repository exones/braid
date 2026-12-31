---
id: '0088/V'
title: "A reviewer's or checker's folder goes once it has reported"
status: Planned
labels: ["kind:story", "tier:L", "ask:data"]
dependencies: ['0088/U']
order: 36
---

## Goal

A reviewer's or checker's folder goes with `braid clean` as soon as it has reported, also while its item still runs, when nothing in it is unsaved or missing on the remote. A worker's folder stays until its item is finished. The largest project loses 2.9 GB of disk per fresh checkout; one had 55 finished-looking helper checkouts at once.

Expected size: about 450 lines in 7 files, half of them tests.

## Start here

- `src/commands/clean.ts`: `reviewThreads` (a finished item's recorded children), `rest` and `t3Kept` (unrecorded `t3-*` checkouts).
- `src/t3/thread-folders.ts`: `folderHeld`, `childGoesOn`: which thread has a folder, and whether it has stopped.
- `src/braids/reviews.ts` (the record of children), `src/braids/roles.ts` and the title code (the names braid gives its threads).
- `docs/cli.md`, "What it removes", "What it never removes", "A finished item's own children".
- Leftovers 2026-12-28-9pn6, 2026-12-28-e4z0 and 2026-12-24-dbnf (`braid inbox show <id>`).

## Change

- **Who counts as a reviewer or checker.** A subagent thread in T3's database that is (a) recorded with the role `review`, for an item or for a programme (`pm/<slug>`), or (b) not recorded, but carries the title braid gives a reviewer (`👀 <repo> <id> review: …`) or a PM's checker (settle the exact form from braid-pm's skill and real titles). A worker, a sprinter, a researcher, a top-level thread, a fork, and any other title keep today's rules.
- **When it has reported.** Its last run ended `completed`, nothing of it or its subagents goes on (`childGoesOn`), and its result was delivered to its parent. A failed, interrupted or cancelled run hasn't reported: today's rules hold.
- **What may go.** Its own `t3-*` checkout of this repository, when no other thread, record or item has it, by every check clean makes today. Its commit must be on the remote: on a remote branch, or at or behind the head of a pull request, read once per run from the remote (`refs/pull/*/head`). It need not be merged. A commit whose relation to a pull request's head can't be told keeps the folder and says so.
- **Where.** `braid clean <id>` and `braid clean <number>` for a running item remove only these folders of the item; the whole-project run also removes the unrecorded ones and the programme checkers'.
- The record of a removed reviewer goes when its item is finished, as today; until then the board still shows the reviewer. Check what else reads the record's folder. `reviewsReadable` (in `main` since 0204) tells an unreadable record from an empty one: with the record unreadable, no folder goes by this rule.
- Shared: `folderHeld` and `childGoesOn`, also used by the board's archiving of orphaned subagents, whose behaviour must not change.

## Already decided

- The user, 2026-12-29 (wooden-chair-ozt6, "A"): "A reviewer's or checker's folder goes once it has reported, also while its item still runs, if nothing in it is unsaved or missing on the remote. A worker's folder stays until its item is finished."
- A moved submodule pointer is already no work in clean, when the submodule is clean and its commit is on its remote (docs/cli.md, "What it never removes"). The 18 folders kept for it on 2026-12-28 were kept by a check made by hand with `git status`. Prove it for a reviewer's checkout with a test; build nothing new unless that test fails.
- A re-check always gets a fresh reviewer, so a finished one isn't needed again. If somebody does write to it after its folder is gone, the thread can't work in the folder: the report says what T3 does then.
- The leftover part of the dropped 0088/L (clean lets go of a folder only finished records hold) is here: finished programme checkers. The rest of 0088/L is not built.
- No agent runs a real clean of a whole project, removes a real scratchpad or writes to T3's database: tests use scratch repositories, a scratch home and a synthetic store (0088/K's).

- Related to 0205 (The board has no Needs You lane, in work beside this): it changes `src/board/*`, `src/notify/*`, `src/commands/board.ts` and `src/commands/coordinate.ts`; leave those files alone. The second of the two to merge into `main` merges `main` first.

## Out of scope

- Any skill change. Whether coordinators and PMs run `braid clean` after each review or check is with the user; a yes goes into 0088/F or the early PR.
- Folders of workers, sprinters, coordinators and PMs of running items; T3's own archiving; the hourly clean's switch (stays off by default).

## Failure modes and required tests

Each kept case is a test that fails when its rule is loosened: a worker's folder of a running item; a reviewer still running, waiting, with a pending background task or a running subagent; one whose run failed or was interrupted; one whose result is not delivered yet; a person's own thread, or a subagent with another title, in the folder; uncommitted, untracked or stashed work; a commit on no branch and behind no pull request; the remote or T3's database unreadable; a reviewer that starts again between the check and the removal.

## Completion

- [x] `braid clean <id>` of a running item removes its stopped, reported reviewers' folders and keeps the worker's
  Proof: tests on a scratch repository with a synthetic store; the kept cases above each fail when their rule is loosened.
- [x] The whole-project clean does the same for reviewers and checkers braid has no record of, and for programme checkers
  Proof: tests with titles as T3 stores them, with and without a record; a thread with any other title keeps its folder.
- [x] A commit no remote branch holds, but that is at or behind a pull request's head, counts as on the remote; any other keeps the folder
  Proof: tests with a scratch remote that has `refs/pull/<n>/head` and no branch: at the head, behind it, beside it, and with the remote unreadable.
- [x] A reviewer's checkout with only a moved submodule pointer, its submodule clean and pushed, goes
  Proof: a test in a repository with a submodule; the same with an unpushed submodule commit is kept.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated (docs/cli.md, docs/board.md if it names the rule, docs/decisions.md), or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the type check's output in report.md's Verified section; CI's full suite is the proof of the tests.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.

## Plan

1. `src/t3/thread-folders.ts`: `StoredThread` also carries the title (no new required column, so the board's read stays as it is).
2. `src/t3/reported.ts` (new): which subagent of a folder is a reviewer or checker (record with role `review`, else the exact title), and whether it has reported: its last run `completed`, its newest result row at its parent `completed` and delivered, written no earlier than that run. A query of its own.
3. `src/braids/on-remote.ts` (new): origin's branch tips and `refs/pull/*/head`, read once per run with one `ls-remote`; whether a commit is at or behind one; a stash that may come from the checkout.
4. `src/commands/clean.ts`: `reportedStays` (the whole rule, asked again right before the removal) and `reportedGoes`, used by `rest` (whole project) and by the item loop for a running item of `braid clean <id>`/`<number>`.
5. Tests in a new `test/clean-reported.test.ts` with the synthetic store (a subagent's result row added); then docs/cli.md, README, D0088.6, report.
