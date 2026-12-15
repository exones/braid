---
id: '0159'
title: "braid clean never removes what it shouldn't, and is fast in a big project"
status: In Progress
labels: ["kind:goal"]
dependencies: []
related: ['0155', '0154', '0152', '0085', '0081', '0158', '0088']
delivery: epic
autonomy: free
---

## Goal

`braid clean` deletes folders and branches, so it must never remove anything that still holds work or belongs to another thread, and every folder it keeps must say why. When a strand or braid finishes, `braid clean <id>` must remove its own worktrees safely and in a few seconds in a big project (about 90 worktrees); the whole-project clean may stay slow (it covers a big surface), but never silent for long (user, 2026-12-14). This is group A of the leftover sweep the user chose (request crunchy-button-ml2m, answer A). Read each leftover in full with `braid inbox`; re-check each on main first and say in the report which were already fixed.

Safety (the leftovers that matter most):
- 2026-11-26-wap4, 2026-11-26-9ufl, 2026-11-26-kw5d: a record whose folder is the parent's or the coordinator's checkout (an old review record, or `braid review` run for a shared researcher) can be removed when T3 has forgotten the child or the thread is idle. Never remove a folder that is the main checkout, another record's folder, or a worktree T3 lists for any thread; refuse such a record when it is written.
- 2026-12-12-xv4b: the compare-and-delete of a branch must not delete a branch checked out in a worktree; plus its test gaps.
- 2026-12-09-qaam: a local tag in a submodule pointing at a commit on no remote is lost with the worktree; keep the folder.
- 2026-12-11-vui4: the dry run says "would remove" a t3-create-locked folder that `--yes` keeps when T3 can't be read; and that folder lands in the user's cleanup request with a T3-lock reason instead of "retry later".
- 2026-12-11-vwss, 2026-12-09-u4a8, 2026-12-09-py2b: cleanup-request race, refresh/withdraw edge cases, the docs on what counts as the same list, an older build's request.
- 2026-11-25-7uiu: a subagent worker's item branch stays until the strand is named.
- 2026-12-10-hnu4: `braid clean <id>` drops the skip lines, so an unreadable folder of that braid is left out silently.
- 2026-12-05-c562: finished `plan-*` and `pm-*` worktrees are never swept.
- 2026-12-09-zdvr (test failureReason through a real forced failure), 2026-12-09-q0iv (one shared maxBuffer constant for git readers).

Speed and feedback:
- 2026-12-12-ushq: check worktrees in parallel (a bounded pool of async git calls) toward a 10–20 s whole-project dry run in a big project, and an item-only read for `braid clean <id>`.
- 2026-12-12-ivmg: print progress for the read before the worktree checks (T3, GitHub, worktree list) and during `accept --merge`'s mergeability wait.

## Already decided

- When in doubt, keep the folder and say why; a false keep is cheap, a false removal is not.
- Order: safety strands before speed strands; the speed work must not change any keep/remove decision (show the same dry-run output before and after on a big-project copy).
- The everix project is the big-project reference for timing, dry runs only (no `--yes` there, nothing written); its checkout is read-only. Fixtures for `--yes`.
- Cleanup-request text stays scrubbed of local paths; 0158 is fixing the scrub at the same time in src/braids/cleanup-request.ts, so merge main often and coordinate through the PM if both touch the same lines.
- Don't change the skills, AGENTS.md or BRAID.md.
- Related to 0088 (braid tidies up after itself in T3, on `braid/0088-braid-tidies-up-after-itself-in-t3`): its 0088/B cuts the `t3` calls in `braid clean`; 0159 changes clean's git checks, its keep rules and its per-item read, not how it asks T3. Whichever merges second merges `main` and keeps both; tell the PM if both touch the same lines.
- Strands: safety first (0159/A–D), then speed (0159/E, F, H), then the docs strand. 0159/C starts after 0158 is in `main` and merged into the braid branch.

## Completion

- [x] No safety leftover above can lose work.
  Proof: a regression test per leftover (wap4/9ufl/kw5d, xv4b, qaam, vui4, 7uiu, hnu4) that fails on main and passes here; report.md maps handle → test.
- [x] Cleanup-request edge cases are settled and documented.
  Proof: tests for vwss/u4a8/py2b cases; docs/cli.md says what counts as the same list.
- [x] Finished plan-* and pm-* worktrees are swept when safe.
  Proof: fixture test; a live one is kept.
- [x] `braid clean <id>` for a finished strand or braid in a few seconds in a big project; no silent stretch over ~5 s in clean, whole-project run included (no time target for the whole run: user, 2026-12-14).
  Proof: timings on the big-project reference (median of 3, machine load noted, main vs this braid alternated), progress-line timestamps, and identical keep/remove decisions to main.
  Accepted by the user: "the speed is satisfactory for now" (2026-12-15, muddy-turtle-0t6r), on the PM's live check: everix `braid clean <id>` 14-27 s vs main 35-60 s, whole run about 3 min vs about 8.5 min, longest silence 5 s or less.
- [x] zdvr and q0iv done.
  Proof: the test and the shared constant.

## Autonomy

PM-run (thread 9b3a8157-f696-45de-ac39-f35a4a90cf9b): security, data and outward: always ask. architecture, dependency and scope: ask when expensive to reverse (the platform or technology, the form of the product, a contract with another braid); scope: also ask for any change to the goal or the Completion boxes, except impact boxes, which the PM decides; otherwise decide and log it. Before merging a story or the final PR into main, send the PM the PR and its head, and merge only on the PM's go.
