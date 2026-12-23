# 0088/O: clean keeps what it can't be sure about

## What changed

1. **T3's data in another shape** (`src/t3/thread-folders.ts`, `src/t3/store.ts`): each field read is checked for the types and words T3 writes today; the table below says what anything else does.
2. **A broken BRAID.md** (`src/board/sweep.ts`): the hourly clean doesn't start when `BRAID.md`, in the checkout or on `origin/<main>`, is empty, has no front matter or no key in it, isn't closed with `---`, can't be parsed or misspells `clean-sweep`, or when there is none in either place. The board and `braid doctor` say which.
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

**A difference from the brief's words:** with only T3's command line hanging, a merged item's own worktree and a merged planning branch still go when T3's database reads and shows no thread in them. D0159.1 and D0088.2 decided that; every other folder stays.

## Docs

- Updated: `docs/cli.md`, `docs/board.md`, `docs/getting-started.md`, `docs/decisions.md` (D0088.4), the help text of `braid clean` in `src/cli.ts`.
- Unchanged, searched for clean, sweep, closed PR and archiving: `README.md`, `docs/autonomy.md`, `docs/development.md`, `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md`.

## Open

- #656 (0097/B) also changes `src/braids/remove-worktree.ts` and `src/commands/clean.ts`: expect a conflict there.
- The PR is larger than the 400 lines expected, most of it tests: a case per field and per broken `BRAID.md`.

For later items:

- A folder that an earlier `braid clean` emptied but for a junction, before this change, is no worktree any more and has no `.git` link, so it stays listed as an orphan folder. Such folders on a machine need one removal by hand, or a rule in `src/braids/leftovers.ts` for a folder that holds only links.

Needs the user: none

## Impact

- components: `braid clean` and the board's hourly clean keep more (closed PRs' items, unknown data in T3's database) and remove a folder with an ignored junction; the board archives fewer subagents; `braid doctor` says why the sweep is off.
- data: `.braid/pruned-artifacts.json` entries may carry `going: true` while a prune runs. Entries written before read as they did.
- upgrade: a project without a `BRAID.md`, or with a broken one, is no longer swept every hour.
- docs: the files under Docs.
- client communication: none for agents; the README is unchanged.

## Verified

- The code, tests included, type-checks: `npm run typecheck`, exit 0.
- The shapes T3 writes today are the ones in the table: log, `Found:` of 2026-12-23, one read-only query, counts only.
- `git worktree remove` leaves an ignored junction, and `unlink` leaves its target whole: log, `Found:` of 2026-12-23.

## Assumed or not checked

- not run here, local tests stopped: every test and the worker gate.
- inferred: the new check passes the real database, from the counts. The new code itself didn't read it, and its time there against the archiving's 10 s limit isn't measured.
- not run, out of scope: a whole-project comparison with `main`, repeated kills of the artifact prune, a run by hand on Linux.
- CI on this code: pending.
