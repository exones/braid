---
id: '0088/I'
title: "A stopped removal of a checkout with submodules is finished by the next clean"
status: Planned
labels: ["kind:story", "tier:L", "ask:data"]
dependencies: ['0088/V']
order: 37
---

## Goal

A removal that was stopped half way never leaves a folder nobody finishes: the next `braid clean` finishes it, or names it with the true reason. In the largest project, whose checkouts have submodules, 35 removals took over 30 minutes and one was cut off inside a folder.

Expected size: about 390 lines in 9 files, half of them tests.

## Start here

- `src/braids/remove-worktree.ts` and `docs/cli.md`, "Deleting a folder": 0097/G deletes a checked folder in a fixed order, in its own process, and a later run finishes it. A worktree with submodules is still left to `git worktree remove --force`: "a stop in the middle of it isn't finished".
- `docs/cli.md`, "What it never removes", the row on half-deleted folders: one with submodules is kept.
- Leftovers 2026-12-22-m735, 2026-12-22-cfys and 2026-12-22-357t, which this strand was made for.

## Change

- braid deletes a checked worktree with submodules the way it deletes any other: resumable, with 0097/G's stop when nothing more is deleted. The submodules' own git folders (under the repository's `worktrees/<name>/modules`) go too, after the checks of today, and last of all git's record.
- A run after a stop at any point finishes the folder, or names it as half deleted with what keeps it, never as "uncommitted changes" only because files are gone.
- The 2-minute stop counts progress, not total time, so many folders in one run need no common limit; the run says how many are left when it is stopped by its own limit.
- **A checker goes with its braid.** `braid clean <number>` (and `braid clean <id>` for a strand a title names) also removes the folder of a PM's checker whose title names exactly that braid (`🧭 <repo> pm check: <number> …`), recorded for a programme or not, by 0088/V's rules for a reported one (`src/t3/reported.ts`, `reportedGoes` in `src/commands/clean.ts`). A title that names no braid or several keeps today's rules.
- **Two skill sentences** (rides here so that it is in the early PR; nothing else in the skills changes): `.agents/skills/braid/SKILL.md`: the coordinator runs `braid clean <id> --yes` for that item after it has read a review; `.agents/skills/braid-pm/SKILL.md`: the PM runs `braid clean <number> --yes` for the braid it checked, after it has read a live check's result. Correct a sentence there that says a reviewer's checkout goes only after the merge. Read 0088/V's report for what the command then removes, and keep to the item, never the whole project.

## Already decided

- The user, 2026-12-30 (silver-piano-fmn1): "A. Yes, add the two sentences", to a request that named exactly these two.
- The PM, 2026-12-30 (cheerful-robot-wfnx, "A. Yes, in 0088/I"): `braid clean <number>` takes the braid's checkers too, so both roles have one command; "The braid's number in the title must match exactly, a title that names none or several braids keeps today's rules, and a test covers each." The recap of the PR into `main` names the change.
- Done in `main` and not built again: folders whose git record is gone are listed with their size and reason (2026-12-22-cfys), leftovers show size and reason in clean and doctor (2026-12-22-357t), and a checkout without submodules is finished after a stop (0097/G, most of 2026-12-22-m735).
- The user, 2026-12-22 (lazy-forest-nsjl): finishing a half-deleted worktree of a finished item deletes ignored files too, as a normal clean does. It covers only what is committed or ignored.
- The checks before a removal don't change: this strand changes how a folder that may go is deleted, not which one may go.
- No agent runs a real clean of a whole project, removes a real scratchpad or writes to T3's database: tests use scratch repositories, a scratch home and a synthetic store (0088/K's).

## Plan

1. `src/braids/delete-folder.ts`: the order stays; new: a `.git` file inside goes in one step before the files around it, and once the folder holds no file any more the record's `modules` is renamed to `modules.braid-deleting`, the one step after which nothing in it is judged again. Then the folder, then those git folders, then git's record.
2. `src/braids/remove-worktree.ts`: `removeChecked` deletes a folder with submodules itself when each submodule's git folder is in the record's `modules` and names that submodule's folder; any other layout stays with `git worktree remove --force`.
3. The half-deleted check reads each submodule through its git folder in the record, as it reads the worktree: files gone are no loss, a file changed or new, a commit, tag or stash on no remote, an unfinished operation or a worktree of its own outside keeps the folder, and the line says "half deleted" and what. A submodule folder with files and no such git folder keeps it too.
4. Folder gone, `modules.braid-deleting` there: braid emptied it, so the next run deletes the rest at its start. Folder gone with `modules` there stays as today (moved by hand).
5. `src/commands/clean.ts`: the count of folders a stall left, and `braid clean <number>`/`<id>` also takes the checkers whose title names exactly that item (`src/t3/reported.ts`), by `reportedGoes`.
6. The two skill sentences, docs, decisions; tests in `test/clean-stopped-submodules.test.ts` (new) and `test/clean-reported.test.ts`.
## Out of scope

- Worktrees somebody locked, and ones reached through a link: they stay with git's own removal. Speed beyond what the new order brings.

## Failure modes and required tests

A stop right after `.git` went, in the middle of a submodule, between the submodules' git folders and git's record; a submodule with unpushed or uncommitted work; a submodule git folder another worktree uses; a file held open on Windows; a link in the folder, which goes as a link.

## Completion

- [x] A stopped removal of a checkout with submodules is finished by the next clean
  Proof: tests on a scratch repository with a submodule, stopped at each point above; the next run leaves no folder, no record and no submodule git folder.
- [x] Work in a submodule keeps the folder, before the first removal and after a stop
  Proof: tests with an unpushed commit, a stash and an uncommitted file; each fails when its check is taken out.
- [x] A half-deleted folder that stays is named as half deleted, with what keeps it
  Proof: a test on the line's text for each kept case.
- [x] `braid clean <number>` removes the folder of a reported checker whose title names that braid, and no other checker's
  Proof: tests with a title that names the braid, another braid, none and several, with and without a programme's record, and one that hasn't reported; each fails when its rule is loosened.
- [x] The braid skill and the braid-pm skill each say when to run `braid clean` for the item, and no sentence in them contradicts it
  Proof: the diff of the two files, and a search for `braid clean` and for the reviewer's checkout over `.agents/skills/` in report.md.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated (docs/cli.md, docs/decisions.md), or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the type check's output in report.md's Verified section; CI's full suite is the proof of the tests.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
