---
id: '0159/B'
title: "clean's branch and folder guards"
status: In Progress
labels: ["kind:story", "tier:M"]
dependencies: ['0159/A']
order: 20
---

## Goal

The remaining ways `braid clean` can lose work or hide what it skips are closed: a branch checked out in a worktree is never deleted, a submodule's unpushed tag keeps its folder, a subagent worker's item branch is removed with its checkout, and `braid clean <id>` prints its skip lines. Closes leftovers 2026-12-12-xv4b, 2026-12-09-qaam, 2026-11-25-7uiu, 2026-12-10-hnu4, 2026-12-09-zdvr and 2026-12-09-q0iv (read each with `braid inbox show <id>`; re-check each on main first and say in report.md which were already fixed).

Expected size: about 300 lines in 6 files, most of it tests.

## Start here

- The six leftovers, in full.
- `src/commands/clean.ts`: `deleteBranchAt` (compare-and-delete with `update-ref -d`), the item path and its skip list in `cleanRun`, `itemWhy`.
- `src/braids/remove-worktree.ts`: `submoduleUnsafe` (`rev-list --branches` misses tags), `failureReason`, `worktreeUnsafe`.
- `src/braids/remove-worktree.ts`, `src/commands/clean.ts`, `src/braids/branches.ts`, `src/braids/numbers.ts`: the repeated 256 MB `maxBuffer`.
- `test/clean-submodules.test.ts`, `test/clean-unreadable.test.ts`, `test/start-clean.test.ts`.

## Change

- xv4b: before `update-ref -d`, check the branch isn't checked out in any worktree (keep it and say where); fill the test gaps the leftover names (a plan-branch removal in the old-against-new scenario, a planted-difference proof) or say in report.md why one isn't worth it; fix the stray doc-comment order.
- qaam: a submodule tag pointing at a commit on no remote keeps the worktree, with a reason naming the tag.
- 7uiu: the item branch of a recorded worker child is the item's own: removed (by the same safe rules) once its recorded checkout is gone, with no "name the strand" skip line.
- hnu4: `braid clean <id>` prints the skip lines for its own braid's folders, as the whole-project run does.
- zdvr: a test that forces a real git failure through `worktreeUnsafe` and shows the reason end to end; `failureReason` never says "exit 0" for a failure.
- From 0159/A (its report): the sweep of unrecorded `t3-*` checkouts (`rest()` in `src/commands/clean.ts`) checks only running threads, so an idle coordinator's merged checkout could still be swept. Keep any folder in the T3 snapshot's `checkouts` (added by 0159/A) there too, with a reason; a regression test that fails on the braid branch before the change. Read leftover 2026-12-13-zq6u (which threads `checkouts` holds) first.
- q0iv: one exported maxBuffer constant (or a reader default in `gitSync`) used by every git reader.
- Shared: `gitSync` / the maxBuffer constant (`src/braids/gitio.ts`), used by every git reader.

## Already decided

- When in doubt, keep and say why. Fixtures for `--yes`; the everix project only for dry runs.
- Related to 0088 (braid tidies up after itself in T3): 0088/B changes clean's T3 reads; this strand doesn't touch them.

## Out of scope

- Records holding another thread's folder (0159/A); cleanup requests (0159/C); speed (0159/E, F).

## Completion

- [x] No branch checked out in a worktree is deleted, and an unpushed submodule tag keeps its folder.
  Proof: a regression test each (xv4b, qaam) that fails on main and passes here; report.md maps handle → test.
- [x] A recorded worker child's item branch goes with its checkout, and `braid clean <id>` shows its skips.
  Proof: a regression test each (7uiu, hnu4) that fails on main and passes here.
- [x] An idle thread's checkout is never swept as an unrecorded `t3-*` folder.
  Proof: a regression test (idle coordinator holding a merged `t3-*` checkout) that fails before the change and passes after.
- [x] zdvr and q0iv done.
  Proof: the forced-failure test; `rg "256 \* 1024 \* 1024" src` shows only the one constant.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
