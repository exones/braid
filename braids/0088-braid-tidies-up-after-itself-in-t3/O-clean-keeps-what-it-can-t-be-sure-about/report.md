# 0088/O: clean keeps what it can't be sure about

## What changed

1. **T3's data in another shape** (`src/t3/thread-folders.ts`, `src/t3/store.ts`): each field read is checked for the types and words T3 writes today; the table below says what anything else does.
2. **A broken BRAID.md** (`src/board/sweep.ts`): the hourly clean doesn't start when `BRAID.md`, in the checkout or on `origin/<main>`, is empty, has no front matter or no key in it, isn't closed with `---`, can't be parsed, misspells `clean-sweep` or has a no-break space beside it, or when there is none in either place. The board and `braid doctor` say which.
3. **Archiving** (`src/board/orphans.ts`): the board picks its candidates from the threads table alone and asks `childGoesOn`, the function clean uses, about each. Without a candidate nothing else is read.
4. **A closed PR** (`src/commands/clean.ts`): the item keeps its worktree, branch and children's checkouts until it is Done or Dropped, and clean says so.
5. The sweep's log line names what went, ten names at most, then `and n more`. `sweepNames` takes names and branches only, no paths.
6. An ignored junction is unlinked and the emptied folder removed (`removeLinks` in `src/braids/remove-worktree.ts`). It acts only when nothing but links and folders is left.
7. `braid clean` says that files git ignores went, or would go, with each removed folder.
8. A prune that was stopped marks its record entry, and the run that finishes it replaces that entry, so `braid doctor` counts the folder once.
9. The `skip-worktree` check takes only `ENOENT` and `ENOTDIR` as "not on disk".

## Why

The live check of #706 found clean removing an open thread's folder, a cut-off `BRAID.md` that didn't stop the sweep, and unfinished subagents archived.

## Each field of T3's database

"All" means that every folder stays and nothing is archived. "Goes on" means the thread counts as working: its folder and its item's stay, and it isn't archived. "Anywhere" means the thread may be in any folder, so every folder stays.

| Field | T3 writes today | Anything else |
| --- | --- | --- |
| thread: `worktreePath` | null or an absolute path | all (also an empty text or a relative path) |
| thread: `lineage`, `parentThreadId`, its id | an object; null or a text | all |
| thread: `relationshipToParent` | null, `subagent`, `fork` | no text, or one without a parent: all. An unknown word: its work counts for its parent, and without a folder it is anywhere |
| thread: `archived_at`, `deleted_at` | null or an ISO time | all |
| no thread in the table | never | all |
| project: `workspace_root` | an absolute path | anywhere, for a thread that would be in the project's folder |
| session: `cwd` | an absolute path | anywhere, for a thread without a checkout |
| run: `status` | one of T3's words | null or unknown: goes on |
| run: `workspacePreparation` | missing, or an object with `type` `root` or `worktree` | anywhere |
| run: `requested_at` | an ISO time | anywhere, whatever a folder's age |
| provider thread: `status` | `idle`, `not_loaded`, `active` | null or unknown: goes on |
| provider thread: `pendingBackgroundTasks` | a list | missing or no list: goes on |
| turn item: `type`, `status` | text, declared NOT NULL | an unknown status of a command, tool call or subagent: goes on. A column that may be empty: all |
| subagent: `completion_delivery_state` | null or one of six words | unknown: goes on. Null owes nothing, as T3 writes it |
| question: `status` | `resolved`, `cancelled`, pending | null or unknown: goes on |
| scheduled task: `enabled` | 0 or 1 | anything but 0: goes on |
| scheduled task: `next_run_at`, `type` | null or a time; a text | any value but null, or any type but `once`: goes on |
| a run, turn, item, result or question without a thread id | never | all |

An unknown *type* of a turn item is not read as work: T3 has many item types (messages, plans) that aren't.

## Validation

Local tests were stopped by the user (2026-12-23): **no test and no local gate ran here**, only `npm run typecheck`. CI runs the tests (Verified, below).

T3 hanging, an empty and a cut-off database, for clean (`test/clean-thread-folders.test.ts`) and archiving (`test/board-orphans.test.ts`):

- `an empty, an emptied and a cut-off database, and one with a folder in another shape, keep every folder (0088/O)`
- `T3's command line hangs: nothing goes that its database doesn't clear, and nothing at all when that can't be read either (0088/O)`
- `T3's signed-in client hangs: the unrecorded T3 checkout and the orphan folder, which only it clears, stay (0088/O)`
- `an empty, an emptied and a cut-off database, and a thread in a shape braid doesn't know: nothing is archived`
- `a T3 that takes the call and never answers it: nothing is archived, and the step ends`

**With only T3's command line hanging** (the PM's answer, salty-lantern-h4ya, 2026-12-23): a merged item's worktree, its old review checkout and a merged planning branch's worktree go when T3's database shows no thread there. Every other folder stays, and all stay when the database can't be read either. Each of the three must be merged and clean at that moment. The tests, all in `test/clean-thread-folders.test.ts`:

| Folder | New or changed file, unmerged commit | A commit made after the check | Database unreadable |
| --- | --- | --- | --- |
| the item's worktree, the old review checkout, the planning worktree (each test covers all three) | `T3's command line hangs: a new or changed file, or a commit that isn't merged, keeps …` | `a commit made after the check keeps …` | `T3's command line hangs: nothing goes that its database doesn't clear, …` |

Two of these did not hold before, whether T3 answered or not, and are fixed in `src/commands/clean.ts`:

- The old review checkout went also with a commit that some branch held but that wasn't merged (the commit itself stayed on that branch). It now needs its commit in the item's base or at or behind the merged PR's head. `test/start-clean.test.ts` pinned the old behaviour: its review checkout went though the PR's head was unknown. The test now shows it kept then, and removed once the head is known.
- A commit made between the check and the removal kept the branch but not the folder. Both stay now.

`braid clean` ends with `note: T3 could not be read (<why>); T3's database alone decided …`, once, in a dry run too, and the hourly clean's log line says it as well (`the log line says when T3's database decided without T3's command line`).

## Review

[First review](https://github.com/exones/braid/pull/726#issuecomment-8009165020): one blocking finding, box 5: the PM kept the code and reworded the box (salty-lantern-h4ya). The PM also agreed to the `going` mark. Its suggestion about a no-break space beside `clean-sweep` is fixed, in the front matter and below it.

[Re-check at 4abbd9b2](https://github.com/exones/braid/pull/726#issuecomment-8009445911): nothing blocking. Its four suggestions go to 0088/P (clean checks every folder's other users); none is built here.

## Docs

- Updated: `docs/cli.md`, `docs/board.md`, `docs/getting-started.md`, `docs/decisions.md` (D0088.4, D0159.1), the help text of `braid clean` in `src/cli.ts`.
- Unchanged, searched for clean, sweep, closed PR and archiving: `README.md`, `docs/autonomy.md`, `docs/development.md`, `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md`.

## Open

- #656 (0097/B) also changes `src/braids/remove-worktree.ts` and `src/commands/clean.ts`: expect a conflict there.
- The braid branch's own suite was red before this strand: 9 archiving tests threw after `main` was merged in, because their fixture lacked the GitHub read that `main`'s tidy step now needs. This PR fixes the fixture.
- The PR is larger than the 400 lines expected, most of it tests: a case per field and per broken `BRAID.md`.

For later items:

- A folder that an earlier `braid clean` emptied but for a junction, before this change, is no worktree any more and has no `.git` link, so it stays listed as an orphan folder. Such folders on a machine need one removal by hand, or a rule in `src/braids/leftovers.ts` for a folder that holds only links.

Needs the user: none

## Impact

- components: `braid clean` and the board's hourly clean keep more (closed PRs' items, unknown data in T3's database, and an old review checkout whose commit isn't merged) and remove a folder with an ignored junction; its note says when T3's database decided alone; the board archives fewer subagents; `braid doctor` says why the sweep is off.
- data: `.braid/pruned-artifacts.json` entries may carry `going: true` while a prune runs. Entries written before read as they did.
- upgrade: a project without a `BRAID.md`, or with a broken one, is no longer swept every hour.
- docs: the files under Docs.
- client communication: none for agents; the README is unchanged.

## Verified

- The code, tests included, type-checks: `npm run typecheck`, exit 0.
- The shapes T3 writes today are the ones in the table: log, `Found:` of 2026-12-23, one read-only query, counts only.
- CI's full suite, leak check included, is green on the final code, 4abbd9b2 (https://github.com/exones/braid/actions/runs/51441194645): Windows 2292 tests, 2289 passed, 0 failed, 3 skipped; Ubuntu 2292 tests, 2288 passed, 0 failed, 4 skipped. The commit after it changes only `braids/`.
- Before the review's fix, `clean-sweep<U+00A0>: off` and `<U+00A0>clean-sweep: off` let the sweep start: the reviewer's run of `sweepOff` on that code.
- The new tests fail on the code before this strand (9c8d5f95 with this PR's test files, b2265c7c, proof PR #727, closed): https://github.com/exones/braid/actions/runs/51431110860, Windows 2281 tests, 2198 passed, 80 failed, 3 skipped; Ubuntu 2281 tests, 2197 passed, 80 failed, 4 skipped. All 80 are in the test files this PR changes, 79 of them the same on both:
  - change 1: 39 cases of `T3's data in another shape keeps the folder: …`, `a new checkout asked for at a time that is no T3 time may be any folder`, and the database test of clean;
  - change 2: the 19 cases of `no sweep starts on a BRAID.md … that is broken: …`, `no BRAID.md in the checkout nor on origin/main starts no sweep; one of the two is enough`, and the doctor test;
  - change 3: 9 signs (`never one …`: a scheduled wake-up, a webhook, a background task, a tool call, a command in an unknown status, a provider's subagent, an owed result, an unknown run status, its own subagent at any depth), `without a candidate no other thread's work is read`, and the database test of archiving;
  - change 4: `an item whose PR closed without a merge keeps its worktree, branch and child's checkout until it is Dropped` and `… Done`;
  - changes 5, 7 and 8: `the log line names what a sweep removed, a long list cut`, `a checkout with only the gate's temp folder and an empty file is removed`, `a prune stopped half-way and finished later is one entry, …`;
  - change 6, Windows only: `an ignored junction (a linked node_modules) goes with the folder; what it points to stays whole` (elsewhere git removes the link itself);
  - change 9, Ubuntu only: `a skip-worktree file that can't be looked at keeps the folder`. The old code kept that folder too, for another reason (git could not open a folder in it), so this proves the new reason, not a loss;
  - `T3's signed-in client hangs: …`: the old code kept the folders too; it only waited 30 s instead of the test's 300 ms, an option this PR adds.
- These new tests, as they stood in that proof run, pass on the old code too, so they guard and prove no change: five field cases (a session's `cwd` 5 and null, an empty `workspace_root`, `next_run_at` no time, a schedule's type a number), `T3's command line hangs: …`, `a T3 that takes the call and never answers it: …`, `a new file that can't be read by its name keeps the folder, also an empty one`, and the BRAID.md files that must still be swept.
- The new check passes the real database: the reviewer's one read-only run, 4745 threads, no open thread without a known place, 4.3 s for the first read and at most 0.8 s per project after it, within the archiving's 10 s limit ([review](https://github.com/exones/braid/pull/726#issuecomment-8009165020)).
- `git worktree remove` leaves an ignored junction, and `unlink` leaves its target whole: log, `Found:` of 2026-12-23.

## Assumed or not checked

- not run here, local tests stopped: every test and the worker gate.
- not measured: how long clean takes to resolve every thread's folder on the real database (the reviewer compared folder paths as text).
- inferred: the new unmerged and late commit tests fail on the code before this round for the old review checkout, and the late commit one for all three folders; no run had both.
- A child recorded without a folder, or an unrecorded subagent's `t3-*` checkout, of an item whose PR closed follows the rule for unrecorded checkouts, not change 4 (from the review, by reading).
- not run, out of scope: a whole-project comparison with `main`, repeated kills of the artifact prune, a run by hand on Linux.
