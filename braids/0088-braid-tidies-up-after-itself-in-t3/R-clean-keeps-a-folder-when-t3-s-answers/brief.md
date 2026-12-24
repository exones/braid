---
id: '0088/R'
title: "clean keeps a folder when T3's answers disagree"
status: Planned
labels: ["kind:task", "tier:L"]
dependencies: ['0088/Q']
order: 36
---

## Goal

The four cases in which the live check of #750 (0097/O, a signed-in T3 read ends in seconds) saw `braid clean --yes` remove a folder an agent may work in are closed on this braid's code, each with a test in the check's own shape. The PM: before the hourly clean may ever be switched on, so it goes into the early PR #706.

Expected size: about 150 lines in 5 files, nearly all tests.

## Start here

- `src/commands/clean.ts`: `reviewThreads`, `heldByThread`, `held`, `readNow`; `src/t3/thread-folders.ts`: `folderHeld`, `childGoesOn`.
- `test/clean-other-users.test.ts` (0088/P's seven shapes) and `test/clean-thread-folders.test.ts`; `test/support/t3-store.ts` for T3's test database.
- `src/commands/moves.ts`: `underWay`, what `braid drop` asks.
- The leftover 2026-12-24-c5eu on the inbox.

## What the live check found

It ran on 0097/O's code, which lacks this braid's strands. The right column is the coordinator's reading of the code at 73bc8362, `inferred:` until a test shows it: before each removal braid reads T3's database, and any thread in the folder keeps it.

| # | Found | On this braid's code |
| --- | --- | --- |
| 1 | T3 can't be read over the sign-in nor the command line: an item's own worktree goes though an agent may run in it, with only a note | 0088/K and 0088/O: the database shows the thread, and when it can't be read either everything stays. With the database readable and no thread there, the merged, clean worktree goes (decided, salty-lantern-h4ya) |
| 2 | The sign-in is refused (401) while the command line works: single threads are still asked over the refused sign-in, so the running thread the command line lists is missed and the folder goes | the database keeps it; not tested in this shape |
| 3 | T3 lists a thread as running and says "not found" for its id: the folder goes, and `braid drop` goes through | clean: the database keeps it, not tested; `drop`: open |
| 4 | A running subagent no record names works in the folder: it goes | 0088/K keeps it; tested by 0088/P for a subagent of a recorded child, not for one of an unrelated thread |

## Change

1. **A test per case** through `braid clean --yes` in a scratch repository, by id and over the whole project, for the item's own worktree and for a recorded child's checkout where the case applies. Each has a control: the same world without the thread, where the folder goes. A case that fails is fixed here: keep the folder when in doubt.
2. **T3's sources disagree.** A thread that T3's list names as running or live, and that its own read then calls unknown, isn't "gone": for clean its record and its folder stay, and `braid drop` treats it as unread and refuses without `--force`, as for a thread T3 gives no answer for. A thread neither the list nor the read knows is gone, as today.
3. **CI on `main`'s tests with this braid's code.** `main` at 61c7c8c0 is merged in. Its new test in `test/clean-item.test.ts` ("signed in, both forms of clean keep this braid's item worktree that another braid's child works in …") was written without T3's test database; if it is red, give it the database, and loosen no assertion about what stays.
4. **A random red.** `test/board-t3-requests.test.ts`, "a T3 question that names a private detail …" (0093/D), forbids the word `zebra` in an output that holds random request names, one of which can be `…-zebra-…` (leftover 2026-12-24-jiie). Use a word no request name can hold.
5. Docs only where one of these makes a sentence untrue.

## Failure modes

- Case 2: a refused sign-in must not turn into "T3 doesn't know the thread" anywhere on the way, which would drop a record.
- Change 2 must not keep the records of threads T3 really forgot: the control case shows one that goes.

## Already decided

- The PM, 2026-12-24: the four cases go into 0088 after 0088/Q, before the hourly clean may be on; when in doubt, keep the folder.
- The coordinator, 2026-12-24: into #706 rather than after it, since #706 is what switches the hourly clean on.
- The PM and the user, 2026-12-23 (salty-lantern-h4ya, A): merged, clean worktrees may go on the word of T3's database while its command line gives no answer.
- The limits on this PC until the PM says otherwise: no local test run, gate or build beyond `npm run typecheck`, not one test file; CI runs the tests; stop no process, list or watch no processes, no command loops or bursts, no clean over a real project, dry run included. The real T3 database is read-only. Never touch drive F:.

## Out of scope

- Which finished threads let go of a folder (0088/L).
- The random leak-check red on Ubuntu (leftover 2026-12-23-gkvd).

## Plan

1. Tests first, one per case in `test/clean-other-users.test.ts`, by the command line and over the sign-in where the case has both, each ending with its control in the same scene.
2. The two readers of T3 (`readFresh`, `readSignedIn`) note a thread whose list row is live and whose read says "no such thread"; the snapshot counts it as unanswered, so `drop` refuses and clean takes T3 as not read. Clean also counts such a recorded child as going on.
3. The word of the 0093/D test, the docs, a red run of the test files alone on the old code.

## Completion

- [ ] None of the four cases loses its folder, by id or over the whole project, and each control goes
  Proof: a test per case that CI ran, named in report.md, which says for each whether it needed a code change.
- [ ] `braid drop` refuses while T3 lists a running thread of the item that its own read calls unknown
  Proof: a test that CI ran, red without the change (or the reading that shows it would be), named in report.md.
- [ ] Docs from BRAID.md `docs` that this change makes untrue are updated
  Proof: report.md lists each doc checked as updated or unchanged.
- [ ] CI's full suite is green on Windows and Ubuntu on the final code (local tests stopped by the user on 2026-12-23)
  Proof: the link to that run in report.md, which also says that the local gate didn't run.
- [ ] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
