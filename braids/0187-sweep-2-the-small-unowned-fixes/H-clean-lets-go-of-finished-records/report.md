# 0187/H: clean lets go of a folder only finished records hold

## What changed

Leftover 2026-12-13-w7fx. `braid clean` removes child agents' checkouts (folders) of merged items, one record per child. When two finished records named the same folder, each held it for the other, so the folder and both records stayed for ever. Now another record's hold is ignored when both it and the record being cleaned are finished (`src/commands/clean.ts`, `othersOf` and `done`). `docs/cli.md` says so. New tests: `test/clean-shared-folder.test.ts`.

This is w7fx from commit 92305f59d without lflg (that stays with 0187/E), and stricter than it in three ways: the live statuses are `queued`, `preparing`, `starting`, `running` and `waiting` (not only `running`); a thread T3 gives no status for counts as not finished; and the record being cleaned must be finished too, not only the other one.

## For the user's decision

**What `braid clean --yes` would now delete that it kept before.** A temporary work folder that two or more agents' records point to (for example a worker's and its reviewer's), and only when every one of those records counts as finished and every check below passes. A record counts as finished when both of these hold:

- its piece of work is finished: the pull request is merged. For a whole braid's own record the braid must also be **Done or Dropped**;
- the task system (T3) either **says it no longer has the agent's thread at all**, or answers that the agent is not queued, preparing, starting, running or waiting.

That deletes:

- the folder, with any files Git ignores inside it (for example `node_modules`, build output or a local `.env`) and its root `temp/` folder, as for any folder clean already removes;
- the two or more records;
- in the same run, the finished item's merged local branch, which was kept only because the folder was.

**The forgotten-thread case, plainly.** The earlier decision D0159.1 made every other record hold a folder, forgotten or not. It did that because an old record could point at its *parent's* folder (say a coordinator's), and once T3 had forgotten the child, or while the parent sat idle, nothing else showed whose folder it was, so it was deleted. With this change, two such records whose pieces of work are finished no longer protect the parent's folder. What still protects it: T3's list naming that folder for any other thread (idle ones too), a running agent in it, it being the main checkout or the folder clean runs in, unsaved work (the table below), and any third record on it that isn't finished. What is left exposed: a clean, fully committed folder of an idle agent that T3's list no longer names, with two finished records on it. Only the folder is lost, not commits.

**What still protects unsaved work** (none of these checks changed; tests are in `test/clean-shared-folder.test.ts` unless named):

| The folder stays when | Test |
| --- | --- |
| another record's work isn't finished | `stays: the other record's item isn't finished` |
| either agent is queued, preparing, starting, running or waiting | `stays: a record's thread is live, in each live status` |
| T3 doesn't answer about an agent | `stays: T3 doesn't answer about a record's thread` |
| T3 answers about an agent without saying its state | `stays: T3 answers about a thread with no status` |
| a braid's early pull request merged but the braid isn't Done or Dropped | `stays: a braid's early PR merged while the braid isn't Done` |
| it has changed or new files that aren't committed, also when T3 has forgotten both agents | `stays: the folder has uncommitted changes`, `stays: two forgotten threads, but the folder has uncommitted changes` |
| it has commits that are on no branch and not pushed | `stays: the folder has commits on no branch and no remote` |
| T3 lists it as the folder of an agent that has no part in these records | `stays: T3 lists the folder as another thread's checkout` |
| it is the main checkout | `test/reviews.test.ts`: `clean never removes the main checkout, even when it is a recorded reviewer's folder` |
| a running agent or the folder clean runs in uses it | `test/reviews.test.ts`: `clean keeps a recorded folder or branch that a running thread or the caller's checkout uses`; `test/clean-item.test.ts`: `clean <number> keeps a checkout that a running thread of another braid's old record (no folder) works in…` |

**Commits that are on a local branch but not pushed:** the folder is removed, and the commits stay on that branch in the repository (test `unpushed commits on the folder's branch: the folder goes, the branch keeps them`). This is how clean already treats any such folder.

**Where the fix does not apply.**

- T3's own list of which agent has which folder is still obeyed. If it gives the folder to both agents, both records still hold each other, as before.
- If it gives it to one of the two only, that agent's own record removes the folder. **The other record stays for as long as T3 lists the first agent with that folder**, on later runs too (test `T3 lists the folder for one of the two finished records' own threads only…`, two runs).
- `braid clean <number>` reads only that braid, so a folder shared with another braid's record stays; a run without a number judges both.

**Not changed, but worth knowing.** A folder with only **one** record is removed today, with the item's merged branch, when its agent is queued, preparing or starting: that older check keeps only a running (or waiting) one. This change doesn't make that wider or narrower.

The choice: merge (finished shared folders get cleaned), or don't (they stay on disk and have to be removed by hand).

## Why

Records and folders piled up with no way for them to go (0159/A review).

## Verified

- The case fails without the change and passes with it: with `src/commands/clean.ts` from b6ffd2781, `node --test --test-name-pattern "^two finished records" test/clean-shared-folder.test.ts` gave `fail 1` (`it is the checkout of review thread w2`, `it is the checkout of worker thread w1`); with the change it passes in the gate run below.
- Local run after merging the braid branch: `npm run verify -- -Tests test/clean-shared-folder.test.ts,test/clean-records.test.ts,test/reviews.test.ts`: exit 0, `tests 45, pass 45, fail 0, skipped 0`, 13 minutes on a loaded machine.
- Before that merge, at 0e6d333e, the 14 files that exercise `braid clean` passed: `tests 173, pass 173, fail 0`.
- Not rerun after the merge, on the PM's request (this machine is at full load): the other clean suites and the rest of the test picker's suggestion (all files that import `clean.ts`). CI runs the full suite on Linux and Windows. A run of 15 files was started and stopped for this.

## Assumed or not checked

- assumed: how often T3 lists a finished child agent with its folder. Not measured, and no dry run was made on this machine's real records, so how many real folders this frees is unknown.
- inferred: the suites not rerun after the merge still pass; CI (Linux and Windows) runs the full suite and is the check.

## Docs

- `docs/cli.md`: updated (the `braid review` row and the "never removes" table).
- `docs/braids-format.md`: the `braid clean` bullet updated.
- `docs/decisions.md`: D0159.1 amended, marked as depending on the user's yes to PR #669; its former row and a decision log line are in `docs/decisions-history.md`.
- `README.md`, `docs/getting-started.md`, `docs/board.md`, `docs/autonomy.md`, `docs/development.md`, `docs/roadmap.md`, `docs/npm-distribution.md`, help text: unaffected.

## Review

PR comment 7972037327, four blocking points: all fixed (the "next run" sentence and its test; `waiting`; forgotten threads and Dropped braids; `braids-format.md` and D0159.1). Its suggestions: the no-status test, the `braid clean <number>` limit, named tests and the branch deletion are in; the single-record gap is below.

For later items:
- Needs an owner: a single record's `queued`, `preparing` or `starting` child doesn't keep its folder or the merged item branch (`src/commands/clean.ts`, `where?.status === "running"`).

Needs the user: `data: braid clean would delete checkouts it keeps today (a folder shared by finished agents' records, also when T3 has forgotten them); decide whether to merge, see "For the user's decision". A yes also amends D0159.1.`

## Impact

- components: `braid clean` removes a folder shared by finished records.
- data: such records leave `.braid/reviews.json`; their folders and the merged item's local branch are deleted.
- docs: `docs/cli.md`, `docs/braids-format.md`, `docs/decisions.md` (D0159.1) and `docs/decisions-history.md`.
