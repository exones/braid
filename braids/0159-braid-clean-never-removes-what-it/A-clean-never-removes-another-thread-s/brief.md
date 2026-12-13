---
id: '0159/A'
title: "clean never removes another thread's folder"
status: To Do
labels: ["kind:story", "tier:L"]
dependencies: []
order: 10
---

## Goal

`braid clean` never removes a folder that is the main checkout, another record's folder, or a worktree T3 lists for any thread, whatever the record that points at it says, and `braid review` / `braid launch --child` refuse to write a record whose folder is another thread's checkout. Closes leftovers 2026-11-26-wap4, 2026-11-26-9ufl and 2026-11-26-kw5d (read each with `braid inbox show <id>`; re-check each on main first and say in report.md which were already fixed).

Expected size: about 250 lines in 5 files, most of it tests.

## Start here

- `braid inbox show 2026-11-26-wap4`, `…-9ufl`, `…-kw5d`: the three cases (an old review record holding the parent's folder with the child forgotten by T3; the same with the parent idle; `braid review` run for a shared researcher).
- `src/commands/clean.ts`: `holder`, `t3Homes`, `reviewThreads`, `rest`, `t3Kept`: where a recorded folder is judged.
- `src/braids/reviews.ts`: `recordReview`, where a child's folder is recorded; `src/commands/requests.ts` `reviewCommand` and the `braid launch --child` path that call it.
- `test/clean-leftovers.test.ts`, `test/clean-sweep.test.ts`: fixtures to extend.

## Change

- One keep rule, applied before any removal of a recorded folder: keep (with a named reason) a folder that is the main checkout, the current checkout, another record's folder, or any thread's worktree in T3's list (`worktreePath`), whether or not the record's own child is still known to T3. When T3 can't be read, keep recorded folders that aren't plainly the child's own `t3-` checkout.
- Refuse at write time: recording a review or child whose folder is the coordinator's own checkout, the main checkout or another recorded thread's folder fails with a message that says which command to use instead (a shared researcher is not a review).
- Shared: `recordReview` (`src/braids/reviews.ts`), used by `braid review`, `braid launch --child` and the board's records.

## Already decided

- When in doubt, keep the folder and say why; a false keep is cheap, a false removal is not.
- Existing bad records are kept on disk as they are (no rewrite of `.braid/` files); clean only refuses to act on them.
- Fixtures for `--yes`; the everix project only for dry runs, never `--yes`, its checkout read-only.

## Out of scope

- Branch guards, cleanup requests and speed (0159/B, C, E, F).

## Plan

1. Re-check the three leftovers on `main` with regression tests in `test/reviews.test.ts` (its fixtures already make merged items with T3-style child checkouts): wap4 (old record whose folder is another record's, child forgotten by T3), 9ufl (old record whose folder is an idle parent's checkout that T3's thread list names, child forgotten), kw5d (`braid review` for a shared researcher from the coordinator's checkout). Run them on `main`'s build first and log the failures.
2. T3's snapshot (`snapshotOf`, src/board/t3.ts) gains `checkouts`: every thread T3's list names (running or not, the live list's too) with its `worktreePath`.
3. `braid clean` (`reviewThreads`): one keep rule `recordedKeep` before any removal of a recorded folder: the main checkout and this checkout (`held`, as now), another record's folder (`folder` or `kept.folder`, any item), or a folder T3's list gives any other thread, whether or not T3 still knows the record's child. T3 unreadable: everything stays kept, as now.
4. `recordChild` (src/commands/requests.ts, behind `braid review` and `braid launch --child`): a worker or review child whose folder is the main checkout, the caller's checkout, another record's folder or its parent's checkout is refused (UsageError, nothing recorded), naming `braid launch <id> --role research --child <thread>` for a shared researcher and `isolation: worktree` for a worker or reviewer. A branch-only match stays a `kept` record as before. Researchers and sprinters are unchanged.
5. Update the existing tests of 0081's `kept` records, docs/braids-format.md and docs/cli.md where they describe the record, and docs/decisions.md (amend D69's 0081 rule).

## Completion

- [x] An old record holding the parent's or the main checkout's folder never leads to its removal, with the child known, forgotten, or T3 unreadable.
  Proof: a regression test per leftover (wap4, 9ufl, kw5d) that fails on main and passes here (show the failing run on main in the log); report.md maps handle → test.
- [x] `braid review` and `braid launch --child` refuse a record whose folder is another thread's checkout.
  Proof: tests for the coordinator's own checkout, the main checkout and another record's folder; a normal child's `t3-` checkout is still recorded.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
  Merged on CI evidence (the PM's decision, funny-cookie-4ny3, A): the local gate passed except start-clean's "still in use" test, which fails under load (leftover 2026-11-28-fvfr, which 0157 fixes); both CI verify jobs ran the full suite green on 4324a101.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
