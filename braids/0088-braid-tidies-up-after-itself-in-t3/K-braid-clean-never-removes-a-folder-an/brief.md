---
id: '0088/K'
title: "braid clean never removes a folder an idle T3 thread still has"
status: Planned
labels: ["kind:story", "tier:L"]
dependencies: ['0088/H']
order: 30
---

## Goal

`braid clean` never removes a checkout that a T3 thread still has, whether the thread runs or not. Today it can: its check "T3 lists it as the checkout of thread …" reads the folder from T3's thread list, and the real list names none (0 of 50 rows on 2026-12-23). So only a running thread protects its folder. An idle thread's clean, pushed checkout can go, and the user or agent who comes back to it finds it gone. Leftover 2026-12-23-g2uu.

Expected size: about 250 lines in 6 files, tests included.

## Start here

- `src/board/t3.ts`: `checkouts`, built from `worktreePath` on the list rows and from the running threads (`occupied`).
- `src/commands/clean.ts`, every place that trusts it:
  - `othersOf`: a recorded child's folder (the leftover's case; needs an old record that points at it);
  - `rest`: an unrecorded `t3-*` checkout. This is wider than the leftover: no record is needed, only a clean checkout whose HEAD is on `origin/<main>`, such as an idle thread that has not committed yet;
  - `finishedWhy`: a PM or planning worktree;
  - `listedFor`: an orphan folder, and the worktree of an item whose PR was closed.
- `src/t3/live.ts`: `liveThreads` already reads the folder per thread, but only for the live statuses, which leave out idle and finished threads.
- `src/t3/store.ts` (0088/E, on this braid branch): reads T3's database read-only. Measured 2026-12-23: `orchestration_v2_projection_threads` has every thread with its `archivedAt` and `deletedAt`, and `payload_json.worktreePath` names a folder for 2509 of the 3144 threads that are neither archived nor deleted. The other 635 have none (`inferred:` they work in the project's own checkout; check it). `src/board/orphans.ts` shows how a reader names the tables and columns it needs.
- 0085/B, 0159/A and 0159/B in `braids/`, and `docs/decisions.md` D0159.1 and D0159.5, which claim the protection.

## Change

- Before clean removes a checkout, it knows for certain that no T3 thread, subagents included, has it. Any thread that isn't archived or deleted and whose checkout is the folder keeps it, whatever its state or title, also when the title names another braid.
- The folder of each thread comes from T3's store, read once for all candidates and again right before each removal, always: a clean takes minutes, and a thread can start in between. If the worker finds a reason the store can't carry this, it stops with a proposal; it doesn't fall back to the signed-in reads of 0097/A.
- A folder is kept when that read fails, is cut off, times out or finds a changed layout, with one line saying so. The same when the second read fails.
- A thread with no folder in the database that could be in the folder being removed counts as unknown, and the folder is kept with a line: the item's own recorded thread, or a child of one.
- One exception, as today: a finished item's own recorded worker and reviewer children don't keep that item's folders, otherwise clean would keep every finished checkout for good. It holds only when the child is known to have stopped: no run queued, preparing, starting, running or waiting, no pending background task, not blocked on a wait for another thread, and no live subagent of its own. Find what shows each of these; where one can't be known, the folder is kept, with a line. A recorded top-level thread gets no exception.
- The whole-project run doesn't get slower by more than a few seconds: no read per thread.
- Every place that reads a folder from T3's list is changed, not only the ones above: search for `checkouts` and `worktreePath` and list what you found in report.md.
- A recorded child whose thread is queued, preparing, starting or waiting counts as going on, like a running one (`reviewThreads` checks only `running` today; use `LIVE_STATUSES`), and its item branch stays too. Leftover 2026-12-22-uln9.
- `docs/cli.md`, `docs/roadmap.md` and D0159.1 and D0159.5 say what is really checked.

## Already decided

- The PM, 2026-12-23: this goes ahead of 0088/D and is based on `main`, not on 0097's branch. The signed-in T3 reads of 0097/A (PR #686) miss agents that still work: a recorded child that is `completed` with a pending background task or blocked on a thread wait, a settled top-level worker in that state, a thread titled for another braid in the item's checkout; and a list cut off after 100 pages counts as complete.
- The PM, 2026-12-23: any thread whose checkout is the folder keeps it, whatever its state or title, and a read that failed or was cut off keeps it too.
- The PM, 2026-12-23: the tests use a thread list as T3 really gives it, with no folder in any row. If a folder can't be known, clean keeps it and says so.
- The PM, 2026-12-23, on the 635 threads with no folder: find out why (they work in the project's main folder, never got a checkout, or the field is empty while a checkout exists) and say it in report.md with the counts, as measured or inferred. If the rule for threads with no folder kept most finished items' checkouts in practice, stop with the numbers and a proposal; don't loosen it.
- The PM, 2026-12-23: the check right before each removal is always made. The exception for a finished item's own recorded worker and reviewer children is confirmed; the last check covers it too: a child that started again keeps the folder.
- The board's hourly sweep (0088/G) runs the same code by itself, so 0088's final PR doesn't merge without this strand.
- Until it is in, agents clean only by item id, never the whole project.

## Out of scope

- Half-deleted worktrees (0088/I); time limits and step names in clean (0097); folders that only finished records hold (0088/L), which comes after this and lets clean delete more.

## Failure modes and required tests

- The fake T3 list in the tests names folders the real one doesn't: the tests use rows shaped like the real list (no `worktreePath`), or they prove nothing.
- An idle top-level thread, an idle subagent, a thread of another project, and a settled thread, each on a clean pushed checkout: kept, on each of the paths above.
- The four cases 0097/A misses, each kept: a recorded child that is `completed` with a pending background task; one blocked on a thread wait; a settled top-level worker in either state; a thread titled for another braid in the item's checkout.
- The store missing, locked, with a changed table or column, or cut off: everything it would have protected is kept, with the line.
- A thread that appears between the first read and the removal, a recorded child that starts again there, and a second read that fails: kept.
- A thread with no folder in the database that could be in the folder: kept.
- A finished item's recorded children, idle after their last run: still removed; one queued, preparing, starting or waiting: kept, with its branch.

## Plan

1. A new reader, `src/t3/thread-folders.ts`, on `src/t3/store.ts`: every thread with its folder, where a thread without one is, and what shows that a thread hasn't stopped.
2. `src/commands/clean.ts` asks it at each of the seven places a folder is removed, and again inside `removeWorktree` and before `removeOrphan`. `checkouts` leaves `src/board/t3.ts`.
3. A recorded child that goes on keeps its record, its checkout and the item's branch.
4. Tests: the reader on synthetic databases; clean on one repository with a folder for each path; the existing clean tests get list rows without folders.
5. Docs, then the dry run on agento before and after.

## Completion

- [x] With rows shaped like T3's real list, clean keeps the checkout of every thread that isn't archived or deleted, on every path that removes a folder
  Proof: the tests above; each fails on the code before this strand.
- [x] A finished item's own recorded children's checkouts still go
  Proof: a test, and the existing clean tests.
- [x] A read-only dry run on agento before and after: the folders it would remove, and which of them a thread still has
  Proof: both lists, without local paths, under report.md's Verified.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated (`docs/cli.md`, `docs/roadmap.md`, `docs/decisions.md`), or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts; while the PM's load rule holds, only the test files the change reaches, and CI on the pushed head as the full run.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
