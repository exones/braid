`braid clean` no longer removes a checkout that a T3 thread still has, whether the thread runs or not. It reads each thread's folder from T3's own database, because T3's thread lists name none.

- **The rule.** Any thread that is neither archived nor deleted keeps its folder, whatever its state, title or project, subagents included. A folder is also kept when the database is missing, locked, cut off or laid out in another way, when it lacks a thread T3 lists, and when a thread without a folder there may be in this one. The line gives the reason.
- **When it is read.** Once for the whole run (all candidates), and again right before each removal. A thread that started in the folder meanwhile keeps it, and so does a second read that fails.
- **Where.** Every path that removes a folder: a merged, Dropped or closed item's worktree, a recorded child's checkout, an old review checkout, `plan/` branches, detached `plan-*`, `pm-*`, unrecorded `t3-*`, and orphan folders. `braid clean <id>` takes the same path as the whole-project run.
- **The one exception.** A finished item's own recorded worker and reviewer subagents, and their subagents, don't keep its folders once the database shows each has stopped: no live run, no pending background task, no unfinished command, tool call or subagent, no result or answer on its way. One that goes on keeps its checkout, its record and the item's worktree and branch (leftover 2026-12-22-uln9); clean asks again right before that worktree goes and right before the branch goes. A live run counts also when its thread is archived or deleted. A recorded top-level thread gets no exception.
- **T3's command line doesn't answer** (the PM's rule, 2026-12-23): a merged, pushed, clean worktree of an item or planning branch may still go when the database is readable and shows no thread in it but the item's own stopped children. When the database can't be read either, it stays and the line says why.
- **The line for a recorded child in that state** says "its checkout is kept" only when a folder is recorded and exists; otherwise that only the record stays, and why.
- **An unrecorded `t3-*` checkout whose subagent still works** (found by the review of 0097/J) is covered. Clean's check against T3's live statuses is still made, but the database check follows it with no exception, in the plan and right before the removal. A test holds this for a `completed` subagent with a pending background task and for one blocked on a thread wait, neither in the live list.

Code: the new `src/t3/thread-folders.ts` (the read and the rule), called from `src/commands/clean.ts`; `removeWorktree` (`src/braids/remove-worktree.ts`) takes a last check. Such a reason never goes into the cleanup request, because the user can't settle it there.

Why: leftover 2026-12-23-g2uu. An idle thread's clean, pushed checkout could go, and whoever came back to it found it gone.

**Threads with no folder.** Measured on 2026-12-23: 640 of 3173 open threads (635 at the first look).

| Threads | Where they are |
|---|---|
| 341 | every session ran in the project's main folder (measured) |
| 284 | no session and no run of their own, and a parent without a folder too; inferred: a provider's own subagents, working where the parent does |
| 14 | the run ended before T3 made the checkout (measured) |
| 1 | a session ran in another folder, which the sessions table names (measured) |

In no case did a checkout exist that the field didn't name. Of 316 recorded worker and reviewer children over all projects, 21 have no folder in the database and 1 isn't in it. So the rule for unknown folders doesn't keep most finished items' checkouts: 56 would still go here.

**Reads of T3's folder, by a search for `checkouts` and `worktreePath`:**

- `src/board/t3.ts`: `checkouts` is removed; only clean used it. `occupied` (running threads) stays.
- `src/commands/clean.ts`: every use changed. What remains is the fallback for an old record without a folder.
- `src/commands/requests.ts`, `src/braids/reviews.ts`, `src/t3/live.ts`, `src/board/t3-mcp.ts`: unchanged. They read one thread's folder from `thread show` or the signed-in reads, or running threads only, and remove nothing.

Docs updated: `docs/cli.md` (what clean never removes, which thread has a folder, a finished item's own children, an unreadable T3; this replaces "Idle threads and an unreadable T3"), `docs/roadmap.md`, `docs/decisions.md` (new D0088.2; D0085.2, D0159.1 and D0159.5 amended), `docs/braids-format.md`, and clean's help text. Checked and unchanged: `README.md`, `docs/getting-started.md`, `docs/board.md` (refers to cli.md), `docs/autonomy.md`, `docs/development.md`, `docs/npm-distribution.md`.

Open:

- Each real removal of a folder or of a finished item's branch costs one more read of the database, about 1 to 2.5 s on this loaded machine.
- If T3 changes its database layout, clean keeps every folder and only its own lines say so; the board's disk view shows nothing (the review's suggestion 4, not built here).
- A finished checkout whose thread was a top-level one, or was never recorded, now stays until that thread is archived or deleted in T3. 0088/L takes up folders only finished work holds.

Decisions:

- The PM's, 2026-12-23: the rules above, in the brief and the log.
- A recorded child the database lacks keeps the folder its record names. T3 keeps the rows of deleted threads, so a missing row can't show that the child stopped.
- A database that lacks a thread T3's list names counts as unreadable: after a T3 update to a new file, the old one would show no new thread.
- A thread for which T3 is still making a **new** checkout has no folder yet, and would have kept every folder in the project while that lasts (seen for minutes in one dry run). It now keeps only folders created after T3 was asked for that checkout, because an older folder can't be the new one. This holds only for a thread that never ran a session. One preparing an existing checkout, one of the item's own, or a folder whose creation time can't be read still keeps the folder. **Please look at this one in the review:** it narrows "unknown keeps" on a proof, not a guess.

For later items: none
Needs the user: none

## Impact

- components: the `braid` CLI (`braid clean`, whole project and by id) and the board, whose hourly sweep runs the same code.
- data: clean reads T3's database, read-only, and removes fewer folders. Nothing braid stores changes. `removeWorktree` has one caller outside its own module (`src/commands/clean.ts`), and its new argument is optional.
- docs: the files listed above.
- client communication: running coordinators and PMs can use the whole-project clean again once 0088 is on `main`; a kept folder's line names the thread to archive or delete.

## Verified

- Every path keeps the checkout of an idle, settled, other-project and subagent thread, with list rows shaped like T3's real ones; an archived or deleted thread holds nothing: `test/clean-thread-folders.test.ts`, nine folders, one per path, each also shown to go when no thread has it.
- The first seven tests of that file fail on the code before this strand: 0 pass, 7 fail. The eighth came with the review round and was not run on it.
- A recorded child that starts again just before its own checkout goes, before the item's worktree goes, or with only the branch left: the item's worktree and branch stay, for the whole project and for `clean <id>` (same file, the eighth test).
- A live run of an archived or a deleted subagent counts: `test/thread-folders.test.ts`.
- A thread that appears between the first read and the removal, a child that starts again there, and a second read that fails: kept (same file).
- T3's command line down, with the database readable and empty of threads, naming a thread, and unreadable, each for the whole project and for `clean <id>`: same file.
- Missing, locked, cut-off and changed databases, and threads without a folder: `test/thread-folders.test.ts`.
- A finished item's own idle children's checkouts still go: `test/clean-thread-folders.test.ts` and the existing clean tests.
- Dry runs of the whole project on this repository, old and new code about 10 minutes apart, T3 readable in both (`run/compare.mjs`, which queries T3's database itself; counts only):

  | | would remove | kept |
  |---|---|---|
  | before | 66 worktrees | 41 |
  | after | 56 worktrees | 51 |

  The folders by name, with the ones a thread still has marked: [run/dry-runs.md](run/dry-runs.md) (written by `run/lists.mjs`). The 10 that differ are all unrecorded `t3-*` checkouts an open thread still has. No folder the new code would remove has a thread other than the item's own recorded children and their subagents. In one more run of the old code T3 timed out; it is not counted. The dry runs were made before the review round; its two code changes don't touch them: one acts only on real removals, the other only on archived or deleted threads that still work, and the database has none (0 of 1323).
- The worker gate, `braid gate -- npm run verify -- -Tests <files>`, in several runs because of the 30-minute limit, all exit 0:
  - thread-folders, clean-thread-folders, clean-abandoned, clean-guards, clean-item, clean-leftovers, clean-programmes, clean-request, clean-sweep, reviews: `tests 127, pass 127, fail 0`
  - clean-pool, clean-submodules, clean-unreadable, clean-large-index, start-clean, done-record, doctor, board-t3-mcp, t3, artifacts-prune, cli: `tests 124, pass 124, fail 0`
  - board-disk, board-sweep, process-budget, startup-modules, and again thread-folders and clean-thread-folders with their last tests: `tests 55, pass 55, fail 0`
  - git-pin and thread-folders, after the fix below: `tests 20, pass 20, fail 0`
  - after the review round, git-pin, thread-folders, clean-thread-folders, clean-abandoned, clean-guards, clean-item, clean-leftovers, clean-programmes, clean-request, clean-sweep, reviews: `tests 133, pass 133, fail 0`; the other files of the earlier runs were not run again
- The first Ubuntu CI run, at ffc3fe9c, failed one test of 2095: `test/git-pin.test.ts`, because `test/thread-folders.test.ts` makes a temporary folder and didn't import the git pin first. It does now. My set had left `git-pin` out.
- The picker suggested every test, because `src/cli.ts` and the shared fixtures changed. The set is the files that run clean, the readers it touches, and the board's sweep; the rest is left to CI.

## Assumed or not checked

- inferred: a thread blocked on a wait for another thread always has a running run in the database. T3's installed code computes that state only from a running run; no live case was caught.
- not checked: a scheduled wake-up of a stopped child. The database read doesn't look for one, so such a child counts as stopped.
- not checked: when T3's command line is down, clean can't compare the database with T3's list, so an outdated database file wouldn't be noticed in that state.
- not checked: a real removal on this repository; `--yes` ran only in scratch repositories.
