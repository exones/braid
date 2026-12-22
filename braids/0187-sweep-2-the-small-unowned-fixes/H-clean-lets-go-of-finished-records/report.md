# 0187/H: clean lets go of a folder only finished records hold

## What changed

Leftover 2026-12-13-w7fx. `braid clean` removes child agents' checkouts (folders) of merged items, one record per child. When two finished records named the same folder, each held it for the other, so the folder and both records stayed for ever. Now another record's hold is ignored when both it and the record being cleaned are finished (`src/commands/clean.ts`, `othersOf` and `done`). `docs/cli.md` says so. New tests: `test/clean-shared-folder.test.ts`.

This is w7fx from commit 92305f59d without lflg (that stays with 0187/E), and stricter than it in three ways: the live statuses are `queued`, `preparing`, `starting`, `running` and `waiting` (not only `running`); a thread T3 gives no status for counts as not finished; and the record being cleaned must be finished too, not only the other one.

## For the user's decision

**What `braid clean --yes` would now delete that it kept before.** A temporary work folder that two or more agents' records point to (for example a worker's and its reviewer's), and only when all of this holds:

- each of those records belongs to a finished piece of work: its pull request is merged (for a whole braid's own record, the braid is also Done);
- the task system (T3) answers about each of those agents, and none is queued, preparing, starting, running or waiting;
- every check below passes.

With the folder go the records, and any files Git ignores inside it (for example `node_modules`, build output or a local `.env`) and the root `temp/` folder. That is the same as for any folder clean already removes.

**What still protects unsaved work** (none of these checks changed):

| The folder stays when | Test in `test/clean-shared-folder.test.ts` |
| --- | --- |
| the other record's work isn't finished | `stays: the other record's item isn't finished` |
| either agent is queued, preparing, starting, running or waiting | `stays: a record's thread is live, in each live status` |
| T3 doesn't answer about an agent | `stays: T3 doesn't answer about a record's thread` |
| a braid's early pull request merged but the braid isn't Done | `stays: a braid's early PR merged while the braid isn't Done` |
| it has changed or new files that aren't committed | `stays: the folder has uncommitted changes` |
| it has commits that are on no branch and not pushed | `stays: the folder has commits on no branch and no remote` |
| T3 lists it as the folder of an agent that has no part in these records | `stays: T3 lists the folder as another thread's checkout` |
| it is the main checkout, the folder clean runs in, or a running agent's folder | existing tests in the clean suites (unchanged code) |

**Commits that are on a local branch but not pushed:** the folder is removed, and the commits stay on that branch in the repository. Nothing is lost (test `unpushed commits on the folder's branch: the folder goes, the branch keeps them`). This is how clean already treats any such folder.

**Where the fix does not apply.** T3's own list of which agent has which folder is still obeyed. If it gives the folder to both agents, both records still hold each other, as before. If it gives it to one of the two only, that agent's own record removes the folder and the other record goes on the next run (test `T3 lists the folder for one of the two finished records' own threads only…`).

**Not changed, but worth knowing.** A folder with only **one** record is removed today when its agent is queued, preparing, starting or waiting, because that older check looks for `running` only. This change doesn't make that wider or narrower.

The choice: merge (finished shared folders get cleaned), or don't (they stay on disk and have to be removed by hand).

## Why

Records and folders piled up with no way for them to go (0159/A review).

## Verified

- The case fails without the change and passes with it: with `src/commands/clean.ts` from b6ffd2781, `node --test --test-name-pattern "^two finished records" test/clean-shared-folder.test.ts` gave `fail 1` (`it is the checkout of review thread w2`, `it is the checkout of worker thread w1`); with the change it passes in the gate run below.
- Gate: `npm run verify -- -Tests` with `test/clean-{shared-folder,guards,item,large-index,leftovers,pool,programmes,request,submodules,sweep,unreadable}.test.ts`, `test/start-clean.test.ts`, `test/reviews.test.ts`, `test/done-record.test.ts`: exit 0, `tests 173, pass 173, fail 0, skipped 0`, 44 minutes on a loaded machine.
- Test picker: it suggested 33 files (all that import `clean.ts`, mostly through shared fixtures). I ran the 14 that exercise `braid clean` or its records, and dropped the trace, stats, metrics, launch, start, CLI, request-gaps, sprinters, stale-gone, writing-reads and unreadable-other-items suites; CI runs them.

## Assumed or not checked

- assumed: how often T3 lists a finished child agent with its folder. Not measured, and no dry run was made on this machine's real records, so how many real folders this frees is unknown.
- inferred: CI (Linux and Windows) passes; the full suite was not run locally.

## Docs

- `docs/cli.md`: updated (the `braid review` row and the "never removes" table).
- `docs/braids-format.md` (`braid clean` bullet) and `docs/decisions.md` (D0159.1) still say another record's folder is never removed. **Not changed here**: this strand was limited to `docs/cli.md` while other strands run.
- `README.md`, `docs/getting-started.md`, `docs/board.md`, `docs/autonomy.md`, `docs/development.md`, `docs/roadmap.md`, `docs/npm-distribution.md`, help text: unaffected.

For later items:
- If the user approves: record the decision beside D0159.1 in `docs/decisions.md` and fix the sentence in `docs/braids-format.md` (0187/F).
- A single record's `queued`, `preparing`, `starting` or `waiting` child doesn't keep its folder (`still running` checks only `running`).
- 0187/E (PR #664) also edits `clean.ts`: expect a small conflict; keep this rule.

Needs the user: `data: braid clean would now delete work folders it keeps today (two finished agents' records on one folder); decide whether to merge, see "For the user's decision".`

## Impact

- components: `braid clean` removes a folder shared by finished records.
- data: such records leave `.braid/reviews.json` and their folders leave the disk.
- docs: `docs/cli.md`; `docs/decisions.md` and `docs/braids-format.md` pending, as above.
