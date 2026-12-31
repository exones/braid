A removal of a checkout with submodules that was stopped at any point is now finished by the next `braid clean`, or its line says that the folder is half deleted and what keeps it. `braid clean <number>` also removes the folder of a PM's checker of that braid once it has reported.

- **Deleting.** braid deletes a checkout with submodules itself, as it does any other: resumable, and stopped after 2 minutes in which nothing more was deleted. The submodules' git folders (in git's record of the worktree) stay whole until the folder holds no file; then one rename sets them aside, the folder goes, they go, and git's record goes last.
- **After a stop.** Every submodule is read through its git folder, also when its own files or its `.git` are gone. Files that are gone are no loss. A changed or new file, a commit, branch or tag on no remote, a stash, an unfinished merge or rebase, or a worktree of its own outside the folder keeps it. When only git's record and the git folders were left, the next run removes them at its start.
- **The line.** Every reason for a half-deleted folder starts with "its folder is half deleted", also the older ones (a lock, a folder git can't open, commits on no branch).
- **Many folders in one run.** The 2 minutes count from the last deletion, so there is no common limit. A run that gave up on a delete ends with `<n> folders not fully deleted: … run the same command again to finish`.
- **Checkers.** `braid clean 0012` takes the checkers whose title names exactly `0012` or a strand of it, `braid clean 0012/A` only those of `0012/A`, recorded on a programme or not, by 0088/V's rules for "has reported", in any state of the item. A title with another four-digit number, one cut off in a number, or none keeps today's rules.
- **Skills.** The coordinator runs `braid clean <id> --yes` after it has read a review, the PM `braid clean <number> --yes` after a live check's result. "Launch a subagent" no longer says that every child's checkout goes only after the merge.

Still left to git's own removal, and so not finished after a stop: a checkout with a lock, one reached through a link, and one with a submodule whose git folder isn't in git's record of the worktree (a `.git` folder of its own). After a stop such a folder is named as half deleted.

Docs checked:

- `docs/cli.md`: updated (what it removes, what it never removes, a reviewer that has reported, deleting a folder, `braid review`)
- the help text in `src/cli.ts`: updated (`clean`, `review`)
- `docs/decisions.md` and `docs/decisions-history.md`: updated (D0088.7 new; D0088.6 and D0085.1)
- `docs/roadmap.md`: updated (the line on braid 0085)
- `README.md`: unchanged; what it says of submodules and of a reviewer that has reported stays true
- `docs/board.md`, `docs/braids-format.md`, `docs/getting-started.md`, `docs/autonomy.md`, `docs/development.md`, `docs/npm-distribution.md`: unchanged; they don't say how a folder is deleted or which checkers go

`braid clean` and the reviewer's checkout in `.agents/skills/` (`git grep -n "braid clean\|remove.*checkout\|checkout.*remove"`):

- `braid/SKILL.md`, "Launch a subagent" 3: corrected (a worker's after the merge, a reviewer's once it has reported)
- `braid/SKILL.md`, "Accept and hand over" 1: the new sentence
- `braid/SKILL.md`, "After the merge" 2: unchanged and still true (the item's branch and what is left of its children)
- `braid-pm/SKILL.md`, "Checking the result live": the new sentence
- `braid-pm/SKILL.md`, "Fast lane" 4: unchanged (after the merge, that item only)
- `braid/assets/braid-md.md` (the hourly clean) and `braid/references/workflow.md` (a folder still in use): unchanged, no contradiction

The change is larger than the expected 390 lines: about 370 new lines of code and 290 of tests, without the fixture that moved to `test/support/submodules.ts`. Reading a half-deleted submodule is most of it.

Decisions:

- The user, 2026-12-30 (silver-piano-fmn1): "A. Yes, add the two sentences".
- The PM, 2026-12-30 (cheerful-robot-wfnx): "A. Yes, in 0088/I", with the exact match of the braid's number.
- The order of the delete, and what is left to git: this strand's, in the log and D0088.7.
- After a stop, the git folder of a submodule that isn't checked out (after `git submodule deinit`) is judged too. A whole worktree's check doesn't look at it, as before.

For the recap of the PR into `main`: `braid clean <number>` now also removes the folders of that braid's reported checkers.

For later items:

- A submodule that isn't checked out (`git submodule deinit`, or a branch without it) keeps its git folder in git's record of the worktree. The check of a whole worktree doesn't look at it, so a commit only it holds goes with the worktree without a word, before this change too.
- The deletes of an orphan folder and of old artifacts still have no stop when nothing more is deleted.

Needs the user: none

## Impact

- components: `braid clean`, and so the board's hourly clean where a project turned it on. `removeWorktree`, `worktreeKept` and `headOf` keep their signatures; `NO_BRANCH_NO_REMOTE` became `safeLifts` (`git grep NO_BRANCH_NO_REMOTE -- src test`: only `src/commands/clean.ts` read it). `reviews`, `reviewerIn` and `notReported` are unchanged. `delete-folder.ts` is started only by `remove-worktree.ts` and one test. The braid and braid-pm skills.
- data: a checkout with submodules is deleted in another order; which one may go is unchanged. A half-deleted one with submodules, kept until now, goes when nothing in it is work, with its ignored files. A checker's folder goes with `braid clean <number>`, where only the whole-project run took it. A new name inside git's record of a worktree, `modules.braid-deleting`, exists only between two steps of a removal. T3's database is only read.
- docs: the files listed above.
- client communication: the two skills change, so running coordinators and PMs need the news after the merge into `main`.

## Verified

- A stop at each of seven points (before and after `.git`, in a submodule, in a nested one, before and after the git folders are set aside, in the middle of them) is finished by the next removal, with no folder, record or git folder left, and another worktree's submodules unchanged: `braid gate -- npm run test -- test/clean-stopped-submodules.test.ts` gave `tests 28, pass 28, fail 0` on Windows, the two cases with a folder a process holds included.
- The same through `braid clean 0001/A --yes`, with the count line, the dry run and the branch: the same file, "braid clean finishes a stopped removal".
- Work in a submodule keeps a half-deleted folder, and each case fails without its check: log, `Measured:`, 2026-12-31. Before the first removal: the cases of `test/clean-submodules.test.ts`, unchanged but for the shared fixture, `tests 26, pass 26, fail 0`.
- The checker rules, each loosened: log, `Measured:`, 2026-12-31. As built: `test/clean-reported.test.ts`, `tests 12, pass 12, fail 0`.
- The type check passes: `braid gate` (`npm run typecheck`) ended with exit code 0. It runs no tests.

## Assumed or not checked

- assumed: the other suites pass, on Ubuntu too. CI on the PR is the proof; its result wasn't known when this was written. One assertion of `test/clean-leftovers.test.ts` was changed to the new words for a half-deleted folder git can't read; that file wasn't run here.
- not checked: the switched-off checks in a whole worktree's submodules; those checks didn't change, and their cases each assert their own reason.
- not checked: `braid clean` on a real project, and the time it takes there; the task forbids it.
- inferred: a removal by an older braid that stopped inside a folder with submodules is finished too when its `.git` was already gone, since git's record looks the same.
