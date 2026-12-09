## 2026-11-28 00:31Z checkpoint

done: src/braids/remove-worktree.ts (worktreeUnsafe: worktree and recursive submodule status/unpushed checks, unreadable = unsafe; removeWorktree: deinit --all --force, worktree remove --force, prune, removed only when the folder is gone; test fault hook failRemovalForTest); all four removal sites in clean.ts use it, and dry runs name the keep reason; builds. next: run test/start-clean.test.ts and test/reviews.test.ts (the run was stopped by the hold, results unknown; old messages "its worktree has changes" / "worktree not removed" changed, update those tests), write test/clean-submodules.test.ts with fixture repos for every failure mode, docs/cli.md clean section, report.md, gate, PR into braid/0085-braid-clean-works-in-repos-with. open: none.

## 2026-11-28 10:12Z

Resumed after the hold. Added the user's binding addition (via the PM) to the brief: deinit and forced removal only in the one verified linked worktree, never the main checkout or another worktree's submodules; regression test and Completion box. `notLinkedWorktree` guards `removeWorktree`.

Merged origin/braid/0085-braid-clean-works-in-repos-with (0077 in main): clean.ts conflict was only the import (spawnSync -> gitSync); remove-worktree.ts uses gitSync too.

Finding: the regression test failed with deinit in place. `git submodule deinit --all --force` run inside a linked worktree removes `submodule.<name>.*` from the shared .git/config, so the main checkout's `git submodule status` turned `-` (uninitialised) although its files stayed. That is the damage class seen in everix4's main checkout.

Decided (data, the safer side; reported to the coordinator): clean runs no deinit at all. `git worktree remove --force` after the checks removes a worktree with submodules and their git dirs under .git/worktrees/<name>/modules. The brief's Change and Failure modes are adjusted; D121 records it.

Tests consolidated into one fixture with subtests: the machine is heavily loaded (one fixture test took 9 min), each fixture costs many git runs.

## 2026-11-28 12:01Z checkpoint

done: safe removal (no deinit, linked-worktree guard, recursive submodule checks) in all four clean sites; braid branch merged (with 0077, at c9140b9d); test/clean-submodules.test.ts passes (12/12, one fixture); start-clean messages updated; docs/cli.md and D121 updated; brief has the binding addition. next: run the gate once (stopped by the restart hold, result unknown; start-clean.test.ts and reviews.test.ts not yet run on the new code), fix what fails, tick boxes, write report.md, push, PR into braid/0085-braid-clean-works-in-repos-with. open: none.

## 2026-11-28 12:19Z checkpoint

done: as at 13731afa, plus the approved decision (no deinit; PM, request little-parrot-ex9y, answer A) in the brief. The braid branch is merged (c9140b9d). next: run test/start-clean.test.ts and test/reviews.test.ts (stopped again by the hold; partial results in this entry's commit message if any), fix what fails, gate once, tick boxes, report.md (with the decision), PR into braid/0085-braid-clean-works-in-repos-with. open: none.

## 2026-12-09 07:15Z

Decided: a superproject commit held by a local branch counts as safe, not only one on a remote. reviews.test.ts pins clean removing a reviewer's checkout with its own commit while keeping its t3/ branch, and the branch lives in the shared repository, deleted only with `git branch -d` or when its tip is on origin or the PR head. A submodule's commits still need a remote: its branches sit in .git/worktrees/<name>/modules and go with the worktree.

## 2026-12-09 07:15Z

Found: the merged check the PM's project tripped on (39 merged branches called not merged against a main checkout 7 commits behind origin, and squash merges) is not in the safe-removal function: it is `merge-base --is-ancestor <branch> HEAD` in clean.ts's item and plan loops, before the removal is reached. Left for 0085/B, as the PM offered. The decision record from this item moved from D121 to D0085.1: the merged braid branch took D121 and switched to per-braid ids.

## 2026-12-09 07:57Z

Found: the reviewer's third case reproduces. With a submodule folder's `.git` moved away, `git status --porcelain --ignore-submodules=none` in the worktree prints nothing although the folder holds files, and `--force` would delete them. The test asserts that empty status before clean runs, and the worktree is now kept with "submodule folder lib is not initialised but holds files".
