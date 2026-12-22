---
id: '0088/I'
title: "Half-deleted worktrees: finish them or name them plainly"
status: Backlog
labels: ["kind:story", "tier:M"]
dependencies: ['0088/H']
order: 50
---

## Goal

A worktree folder that a stopped delete left half gone never stays without anyone knowing: `braid clean` finishes it when that is provably safe, and otherwise names it with its size and a reason a person understands. One such folder was about 700 MB.

What works at the end:

- A removal that stopped with `.git` still in the folder is finished by the next clean, instead of reading as uncommitted changes for good (leftover 2026-12-22-m735; its idea is a marker written before the delete starts, in `src/braids/remove-worktree.ts`).
- A folder without `.git` whose git record is already gone can't be tied to a repository, so clean never deletes it. Clean lists it under T3's worktree root with its size, and the user deletes it (leftover 2026-12-22-cfys).
- What is left of leftover 2026-12-22-357t: such a folder shows its size and a plain reason in the run's lines, the cleanup request and `braid doctor`; and git's stale records are pruned only when nothing needs them.

## Already known

- 0097/B (braid clean ends in seconds, PR #656) already lets a second clean finish a folder without `.git` that a git record still names, and no longer runs `git worktree prune` after a removal, because that dropped the records those folders need. So any pruning here skips a record whose folder still exists.
- 0097/G (braid clean says what it is doing and stops a stuck step) comes next in the same files: time limits, named steps, `.git` deleted first and the record last. This strand starts after it is in `main`; 0097's coordinator says when. Folders stopped by an older clean or by something else, and probably worktrees with submodules, are what is left for m735. Time limits in clean stay with 0097.
- A tested fix from 0088/H is commit 0045deffd on branch `wip-0088-h-half-deleted`, written before 0097/B: compare it with `main` first and take only what is still missing.
- The user, 2026-12-22 (request lazy-forest-nsjl, asked by 0097): "A. Yes, delete ignored files too, as a normal clean does". It covers only this case: `braid clean` finishing a half-deleted worktree that git still has a record of, for a finished item, when everything left in it is committed or ignored. It doesn't cover a folder no repository claims (cfys), nor one with uncommitted or untracked files or a lock: deleting any of those needs its own question to the user.

## Open questions

- Is the marker still needed once 0097/G deletes `.git` first?
- Does this delete anything the user's answer above doesn't cover? Then it is a data case (`ask:data`) and goes to the user before the merge.
