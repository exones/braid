# 0088/P: clean checks every folder's other users

`braid clean` now keeps the folder in all seven cases in which the live check of #732 saw it go. The code is built on b3573044, the braid branch after `main` with 0097/B and 0097/J was merged in, and the seven were judged again there.

## What changed

1. **Another item's worktree** (`otherItems` in `src/commands/clean.ts`): a recorded child's folder on another item's `braid/…` branch, a `plan/…` or a `pm/…` branch isn't the record's to remove. The line names whose it is, the record stays until the folder is gone, and that item's own rules still remove its worktree, in the same run too.
2. **A closed thread that still works** (`src/t3/thread-folders.ts`): an archived or deleted thread keeps the folder it is in while it, or a subagent of it at any depth, shows a sign of work. With no place that can be told, it may be in any folder, as an open one.
3. **A new folder with only a link** (`newLink` in `src/braids/remove-worktree.ts`): a link that is neither tracked nor ignored counts as an untracked file, whatever it points to, at any depth, in a worktree, a submodule, a half-deleted folder and an orphan folder (`src/braids/leftovers.ts`). Ignored links go as before, and so does one under the root `temp/`. No link is followed.
4. **The small ones:** all four are done.
   - The note about T3's database goes by every read of the run: `T3's database alone decided …; at one point the database couldn't be read either (<why>)`.
   - The retry of a busy folder stops when a file in it was written or changed during the pause: `busy, retry later: a file in it was written while it was being removed`. What the first try deleted doesn't count.
   - A moved tip is `busy, retry later: its tip moved since it was checked` and no longer reaches the cleanup request.
   - `docs/cli.md` says what a late commit does to the old review checkout.
5. **15 tests that came with `main`** got the threads they are about in T3's test database (a commit of its own, tests only; below).

## The seven cases

All in `test/clean-other-users.test.ts`, dry and with `--yes`, by id and over the whole project (3 is an unrecorded checkout, so over the whole project only). "Before" is the proof run on b3573044.

| # | Test | Before |
| --- | --- | --- |
| 1 | `1: the parent of a recorded child runs in the child's folder and T3 gives no answer for it: …` | kept already |
| 2 | `2: a subagent of the recorded child, which no record names, runs in its folder: …` | kept already |
| 3 | `3: a pending background task keeps the folder of its completed thread, also of an archived or deleted one` | red: an archived thread's folder went. An open one's was kept already |
| 4 | `4: a record that names the worktree of another item, …` and `4: the other item's own rules still remove its worktree …` | red |
| 5 | `5: a change hidden by assume-unchanged keeps the recorded child's folder` | kept already |
| 6 | `6: T3's list shows a thread running but refuses to show it: …` | kept already |
| 7 | `7: a new link to nothing or to an empty folder …`, `7: such a link keeps a half-deleted folder and an orphan folder too; …`, `7: such a link in a submodule …` | red on Windows. On Linux git lists the link, so it was kept |

What must still go:

- `the control: a finished child's own checkout, clean and merged, goes, …`
- `7: an ignored link in a new folder, empty new folders and a link under the gate's temp folder don't keep it; the targets stay whole`
- `an ignored junction (a linked node_modules) goes with the folder; what it points to stays whole` (0088/O's)

The small ones: `the note says that T3's database decided also when a later read of it failed`, `a file written or changed while a busy folder waits for its retry keeps it as busy; …`, and the new lines in `a commit made after the check keeps …`. All three were red before.

## The 15 tests of the merge

b3573044 was red with the same 15 tests on Windows and Ubuntu (https://github.com/exones/braid/actions/runs/51448001459). One cause: they gave T3's test database none of the threads they are about, so 0088/K kept the folders. No fault of the merge showed, and no product code was changed for them.

- `test/support/agent-states.ts`, 12: the `clean` cell of six states, signed in and by the command line. With the threads in the database, `child: finished`, `child: archived` and `titled for another braid, elsewhere` answer as on `main`. Three now differ on purpose, each with its reason there:
  - `top-level: finished` is kept: an idle thread that isn't archived keeps its folder.
  - `child: not known to T3` is kept: the database lacks the child too.
  - `top-level: running, its read refused` is `unread`, its folder kept: case 6.
- `test/clean-guards.test.ts`, `one thread T3 gives no answer for …`: the database lacks the thread T3 says it doesn't have, so its item's folder stays in that run, its record goes, and the next run removes the folder.
- `test/clean-item.test.ts`, `clean <number> signed in reads only …`: same expectations, with the threads in the database.
- `test/clean-item.test.ts`, `the whole-project dry run, signed in, …`: same expectations; the two threads T3 no longer finds are deleted ones there.

## What it costs, and the counts

- **Change 2:** 4771 threads in T3's real database, 1324 of them archived or deleted. On those: runs going on 0, turns 0, background tasks 0, unfinished commands, tool calls or subagents 0, results on their way 0, open questions 0, scheduled wake-ups 0; through a subagent 0. So no dead sign keeps a folder today. One could later; deleting the scheduled task, or T3 ending the run, clears it.
- **Change 3:** the new folders come from the listing clean already makes, so no process is added for a worktree or submodule (one more only for a half-deleted or an orphan folder, and one per folder level when a new folder holds folders or links). That listing took, warm:

| Checkout | Before | Now |
| --- | --- | --- |
| 3,227 files, full `node_modules` | 0.13 s | 0.17 to 0.25 s |
| 19,973 files, `node_modules` | 0.13 to 0.19 s | 0.62 s (first run 2.8 s) |
| 27,022 files | 0.28 to 0.36 s | 1.2 to 1.5 s |

## Validation

Local tests are stopped on this computer: **no test and no local gate ran here**, only `npm run typecheck`. CI ran the tests (Verified, below).

## Docs

- Updated: `docs/cli.md` (what is never removed, an unreadable T3), `docs/decisions.md` (D0088.2).
- Unchanged, searched for clean, archived, links and busy: `README.md`, `docs/getting-started.md`, `docs/board.md`, `docs/autonomy.md`, `docs/development.md`, `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md`, the help text in `src/cli.ts`.

## Open

- The PR is larger than the 350 lines expected: about 170 lines of code, the rest tests, docs and the 15 tests of the merge.
- A file written during the first try itself, before the pause, isn't noticed when that try fails: only the pause is covered, as the brief asks.
- A link that stands in the place of a submodule that isn't initialised isn't seen: git tracks that path.

For later items:

- When records of two items name the same folder, each keeps it because of the other (`othersOf`, 0159/A), so neither run ever removes it or drops its record. It costs disk space only. A rule could let the item whose branch the folder is on decide.

Needs the user: none

## Impact

- components: `braid clean` and the board's hourly clean keep more: another item's worktree named by a record, the folder of an archived or deleted thread that still works, a folder with a new link in it, and a busy folder written to meanwhile. Archiving on the board is unchanged: it asks `childGoesOn`, which didn't change (`src/board/orphans.ts`, the only other user of `src/t3/thread-folders.ts`).
- data: none written in another form; reviews records that name another item's worktree now stay until that folder is gone.
- docs: `docs/cli.md` and `docs/decisions.md`, as above.

## Verified

- The code, tests included, type-checks: `npm run typecheck`, exit 0.
- CI's full suite is green on the final code, 4307a81c: https://github.com/exones/braid/actions/runs/51450163930. Windows 2472 tests, 2469 passed, 0 failed, 3 skipped; Ubuntu 2472 tests, 2468 passed, 0 failed, 4 skipped. The commit after it changes only `braids/`.
- The new tests are red on the code before: b3573044 with this PR's test files (f54b3afe, proof PR #743, closed, branch deleted), https://github.com/exones/braid/actions/runs/51450180731. Windows 10 failed of 2472, Ubuntu 7: case 3, both of case 4, the three small ones and `an archived or deleted thread keeps the folder it is in …` on both; the three of case 7 on Windows only. The 15 tests of the merge pass there, so their fix needs no product code.
- The counts and times: log, `Measured:` of 2026-12-23. The counts are from one read-only script over the database, the times from `git ls-files` run by hand on three checkouts.
- How git shows a junction: log, `Found:` of 2026-12-23.

## Assumed or not checked

- not run here: every test, the worker gate, and `braid clean` itself on any real project.
- inferred: the time a whole clean gains or loses. Only the one git call was measured, not a run.
- inferred: case 7 on an orphan folder is red on the old code by itself; the proof test stopped at the half-deleted folder before it.
