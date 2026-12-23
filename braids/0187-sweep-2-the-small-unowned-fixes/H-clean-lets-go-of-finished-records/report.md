# 0187/H: clean lets go of a folder only finished records hold

## What changed

Leftover 2026-12-13-w7fx. `braid clean` removes child agents' checkouts (folders) of merged items, one record per child. When two finished records named the same folder, each held it for the other, so the folder and both records stayed for ever. Now another record's hold is ignored when both it and the record being cleaned are finished (`src/commands/clean.ts`, `othersOf` and `done`). `docs/cli.md` says so. New tests: `test/clean-shared-folder.test.ts`.

This is w7fx from commit 92305f59d without lflg (0187/E merged that), and stricter than it: all of `queued`, `preparing`, `starting`, `running` and `waiting` are live; a thread T3 no longer has, or gives no status for, or whose parent T3 doesn't answer about, is not finished; and the record being cleaned must be finished too, not only the other one.

## For the user's decision

**Newly deleted by `braid clean --yes`:** a temporary work folder that two or more agents' records point to (for example a worker's and its reviewer's), when every one of those records is finished:

- its work is finished: the pull request is merged (for a whole braid's own record, the braid is also Done or Dropped);
- T3, the task system, **still knows the agent's thread**, says it is not queued, preparing, starting, running or waiting, and answers about the thread's parent.

With the folder go: its files that Git ignores (such as `node_modules`, build output, a local `.env`), its `temp/` folder, the checkout's own `t3/…` branch, the records, and the finished item's merged local branch. No commit is lost.

**What protects unsaved work** (tests are in `test/clean-shared-folder.test.ts` unless named):

| The folder stays when | Test |
| --- | --- |
| it has changed or new files that aren't committed | `stays: the folder has uncommitted changes` |
| it has commits on no branch and not pushed | `stays: the folder has commits on no branch and no remote` |
| (commits on a local branch, not pushed: the folder goes, the branch keeps them) | `unpushed commits on the folder's branch: the folder goes, the branch keeps them` |
| T3 no longer has one of the agents' threads | `stays: T3 no longer has one record's thread, or both` |
| T3 doesn't answer about an agent or its parent, or gives no state | `stays: T3 doesn't answer about a record's thread`, `…about the records' parent`, `stays: T3 answers about a thread with no status` |
| an agent is queued, preparing, starting, running or waiting | `stays: a record's thread is live, in each live status` |
| the other record's work isn't finished | `stays: the other record's item isn't finished`, `stays: a braid's early PR merged while the braid isn't Done` |
| the folder, or its branch, is that of the agent's parent thread (for example a coordinator), idle or not | `stays: two finished records on an idle parent's folder…` |
| a running thread T3 lists, or any running agent braid recorded, uses it | `stays: a running thread neither record is of uses the folder…` |
| it is the main checkout or the folder clean runs in | `test/reviews.test.ts`: `clean never removes the main checkout…`, `clean keeps a recorded folder or branch that a running thread or the caller's checkout uses` |

**Still exposed:**

- **An idle thread's folder is not protected**, unless that thread is the recorded agent's parent. T3's thread list names no folder. So another coordinator's folder, or your own T3 work folder, that two finished records point at and that has everything committed, would be deleted, with its ignored files and `temp/`. New records can't point at someone else's folder; this needs old ones. The gap is older than this change (it applies to single records too) and is noted in the inbox.
- A running subagent that braid didn't record is not seen (unless its parent counts as working in that folder).
- As before this change: a folder with only one record is removed when its agent is queued, preparing or starting.

**Choice:** merge (finished shared folders get cleaned, and decision D0159.1 is amended), or don't (they stay on disk and have to be removed by hand).

## Why

Records and folders piled up with no way for them to go (0159/A review).

## Verified

- The case fails without the change and passes with it: with `src/commands/clean.ts` from b6ffd2781, `node --test --test-name-pattern "^two finished records" test/clean-shared-folder.test.ts` gave `fail 1` (`it is the checkout of review thread w2`, `it is the checkout of worker thread w1`); with the change it passes in the gate run below.
- Local run at this head: `npm run verify -- -Tests test/clean-shared-folder.test.ts,test/clean-records.test.ts,test/reviews.test.ts`: exit 0, `tests 46, pass 46, fail 0, skipped 0`, 8 minutes.
- Before the braid branch was merged in, at 0e6d333e, the 14 files that exercise `braid clean` passed (`tests 173, pass 173, fail 0`). The other clean suites and the rest of the picker's suggestion are not rerun locally since (the PM's request, this machine's load); CI runs the full suite on Linux and Windows.
- `t3 thread list` rows name no folder: measured by the reviewer (PR comment 7972864487: 0 of 50 rows), and `src/board/t3.ts` says "a list row has no checkout".

## Assumed or not checked

- assumed: how often T3 lists a finished child agent with its folder. Not measured, and no dry run was made on this machine's real records, so how many real folders this frees is unknown.
- inferred: the suites not rerun after the merge still pass; CI (Linux and Windows) runs the full suite and is the check.

## Docs

- `docs/cli.md`: the `braid review` row and the "never removes" table.
- `docs/braids-format.md`: the `braid clean` bullet.
- `docs/decisions.md`: D0159.1 amended, depending on the user's yes to PR #669; former row and decision log line in `docs/decisions-history.md`.
- Still claiming that T3's list protects idle threads' folders, not changed here (the gap is in the inbox): `docs/decisions.md` D0159.5, `docs/roadmap.md`.
- `README.md`, `docs/getting-started.md`, `docs/board.md`, `docs/autonomy.md`, `docs/development.md`, `docs/npm-distribution.md`, help text: unaffected.

## Review

PR comments 7972037327 and 7972864487: all blocking points fixed. The second led to the narrower rule (a forgotten thread keeps holding). Beyond the request, a record also keeps holding while T3 doesn't answer about its parent thread, since the parent check could not run.

For later items:
- Needs an owner: a single record's `queued`, `preparing` or `starting` child doesn't keep its folder or the merged item branch (`src/commands/clean.ts`, `where?.status === "running"`).
- In the inbox (the coordinator): an idle thread's folder isn't protected, as `t3 thread list` names none.

Needs the user: `data: braid clean would delete work folders it keeps today (a folder two finished agents' records point at; an idle thread's folder is not protected unless it is the agent's parent); decide whether to merge, see "For the user's decision". A yes also amends D0159.1.`

## Impact

- components: `braid clean` removes a folder shared by finished records.
- data: such records leave `.braid/reviews.json`; their folders and the merged item's local branch are deleted.
- docs: `docs/cli.md`, `docs/braids-format.md`, `docs/decisions.md` (D0159.1) and `docs/decisions-history.md`.
