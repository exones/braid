---
id: '0088/P'
title: "clean checks every folder's other users: the second live check's findings"
status: Planned
labels: ["kind:task", "tier:L"]
dependencies: ['0088/O']
order: 34
---

## Goal

All seven ways in which the live check of 0097/B (braid clean ends in seconds, PR #732) saw `braid clean --yes` remove something it must keep are closed, each with a test in the check's own shape. The PM: the hourly clean must not be on by default before that, because five of them can pull a folder from under a running agent.

Expected size: about 350 lines in 8 files, most of it tests.

## Start here

- `src/commands/clean.ts`: `reviewThreads`, `othersOf`, `holder`, `rest`.
- `src/t3/thread-folders.ts`: `folderHeld`, `busyOf`, `childGoesOn`; `open` and `places` in `readStoredThreads`.
- `src/braids/remove-worktree.ts`: `realChanges`, `worktreeUnsafe`, `removeWorktree`, `removeLinks`.

## What the live check found

It ran on 0097/B's code, which lacks this braid's strands. The middle column is the coordinator's reading of the code at 0088/O's head 4abbd9b2, `inferred:` until a test shows it.

| # | Found | On this braid's code | Here |
| --- | --- | --- | --- |
| 1 | By id: the record's parent thread gave no answer while it ran in that same folder; the folder went | 0088/K: T3's database shows the parent there | test |
| 2 | Whole project: the recorded thread is idle, a subagent of it that no record names runs in the folder; it went | 0088/K: the family of the recorded thread is asked | test |
| 3 | Whole project: an unrecorded `t3-*` folder whose subagent is completed but has a pending background task; it went | 0088/K keeps it while that thread is open. An archived or deleted thread that still works holds nothing (`folderHeld` skips a thread that isn't open) | fix, test |
| 4 | A merged item's record names the item worktree of another, open item; that worktree went (it was clean) | open: `othersOf` asks only the other records' folders, so a worktree no thread is in still goes | fix, test |
| 5 | A change hidden by `assume-unchanged` went with the folder | 0088/N | test, if N's isn't the same case |
| 6 | T3's list shows a thread running but its `show` is refused; the merged item's worktree went | 0088/K, when the database shows the thread there | test |
| 7 | A new folder that holds only a junction to nothing, or to an empty folder: clean deleted the committed files, said "busy, retry later", and the next run said "not a worktree" | open: `git status` doesn't list such a folder. Since 0088/O the whole folder goes, link included | fix, test |

## Change

1. **Another item's worktree stays (4).** A recorded child's folder that is the worktree of a branch of another item (`braid/…`, `plan/…`, `pm/…`) isn't the record's to remove, whatever that item's state: that item's own rules decide about it. The reason names the item. The record is handled as for a folder that is another record's today.
2. **A thread that still works holds its folder (3).** An archived or deleted thread with a sign of work going on (`busyOf`) keeps the folder it is in, as an open one does. When its place can't be told, it is treated as an open thread's.
3. **A new folder with only a link stays (7).** Before anything is deleted, a link that isn't tracked and isn't ignored counts as an untracked file, also when it points to nothing or to an empty folder, at any depth. An ignored one (a linked `node_modules`) goes as 0088/O made it. A dry run says the same as a real run.
4. **Tests in the check's shape for all seven,** through `braid clean --yes` in a scratch repository, by id and over the whole project where the table says so. When one of 1, 2, 5 and 6 fails, fix it here and say so in the report.

5. **Small ones from 0088/O's re-check** (https://github.com/exones/braid/pull/726#issuecomment-8009445911), each only if it is a few lines; otherwise a line under "For later items:" that stands on its own:
   - The note that T3's database alone decided goes by the last read, so it can say the database couldn't be read after it already decided a removal. It must say what happened in the run (`src/commands/clean.ts`, `heldNow` and the note at the end).
   - The one retry of a busy folder (`removeWorktree`) asks again about threads and commits, but not about files written during the pause. A new file must keep the folder. The files the first try already deleted must not make a half-removed folder read as changed.
   - "its tip moved since it was checked, retry later" clears by itself, so it must not reach the cleanup request (`userCanAct`).
   - `docs/cli.md`: for a late commit the old review checkout gives another reason than the text says, and it goes when that commit is itself merged.

## Failure modes

- Change 1 must not keep a child's own checkout that sits on its own item's branch.
- Change 2: a dead sign of work on a thread archived long ago would keep a folder for ever. Count with one read-only query on the real database how many archived or deleted threads show a sign, and name the count per sign in the report; if it is more than a handful, stop and propose.
- Change 3: walking a checkout with a full `node_modules` on every clean is slow. Look only where git doesn't already answer, never follow a link, and say what it costs on a large checkout.
- A link must be removed or kept as a link: its target is never touched.

Regression tests: for 3, 4 and 7, red on the code before this strand, shown by a draft PR with only the test files. For 1, 2, 5 and 6 a test may pass there already; the report says which do.

## Already decided

- The PM, 2026-12-23: the seven findings, one strand for what is left, and no hourly clean by default before all seven are fixed.
- The coordinator, 2026-12-23: the early PR #706 waits for this strand, instead of shipping with the hourly clean off and turning it on later (told to the PM, who may change it).
- 0097/B changes `src/commands/clean.ts` and `src/braids/remove-worktree.ts` too: move no code there.
- The limits on this PC until the PM says otherwise: no local test run or gate (one `npm run typecheck` is fine; CI runs the tests), stop no process, list or watch no processes, no command loops or bursts, no clean over a whole real project, dry run included. The real T3 database is read-only.

## Plan

1. `src/t3/thread-folders.ts`: a closed thread with a sign of work, or that a working one works for, holds its folder like an open one.
2. `src/commands/clean.ts`: a recorded folder on another item's, a planning or a programme's branch isn't the record's; the note goes by every read of the run; a moved tip counts as busy.
3. `src/braids/remove-worktree.ts` and `src/braids/leftovers.ts`: the listing that finds submodules also names the new folders, in the same process; only those are walked for links. The busy retry compares the files on disk before and after its pause.
4. `test/clean-other-users.test.ts`: the seven shapes, by id and over the whole project; unit tests beside the code they test.
5. A commit of its own: the 15 tests that came with `main` get T3's test database.
6. A proof PR with only the test files on b3573044, then the report.

## Out of scope

- Which finished threads let go of a folder (0088/L).
- Half-deleted folders from earlier runs (0088/I).

## Completion

- [x] None of the seven shapes loses its folder, by id or over the whole project
  Proof: a test per row of the table that CI ran, named in report.md; those for 3, 4 and 7 red on the code before.
- [x] A finished child's own checkout, clean and merged, still goes, and so does one with an ignored junction, its target intact
  Proof: tests that CI ran, named in report.md.
- [x] The small ones of change 5 are done, or noted under "For later items:" with why
  Proof: a test for each one done that changes behaviour, named in report.md.
- [x] The cost of change 3 on a large checkout and the counts for change 2 are known
  Proof: the numbers and how they were read, in report.md.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] CI's full suite is green on Windows and Ubuntu on the final code (local tests stopped by the user on 2026-12-23)
  Proof: the link to that run in report.md, which also says that the local gate didn't run.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
