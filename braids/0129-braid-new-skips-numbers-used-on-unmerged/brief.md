---
id: '0129'
title: "braid new skips numbers used on unmerged branches"
status: To Do
labels: ["kind:story", "tier:S", "sprinter"]
dependencies: []
delivery: epic
---

## Goal

`braid new` and `braid strand new` never hand out a number or letter that another checkout of the same repository already holds, so two braids made minutes apart on one machine can't share a number. Today they can: 0125 and 0127 were each taken twice on 2026-12-04 (inbox idea 2026-12-04-aga8).

Expected size: about 60 lines of code and 60 of tests in 3 files, plus two doc lines.

## Cause (found by the coordinator, measured)

`takenIds` (`src/braids/numbers.ts`) already reads the working tree plus every path under `braids/` in the history of all local and remote-tracking branches (`git log --branches --remotes --name-only -- braids`), after `git fetch --all` unless `--no-fetch`. Existing tests cover a remote branch's number (`test/edit.test.ts`, "braid numbers on remote branches and in deleted folders are not reused"). So the inbox idea's proposal (read every pushed branch) is already in place.

The collisions came from the window between `braid new` and the first commit. All agents here work in worktrees of one repository (77 of them). Reflogs show:
- `docs/outline-changes-know-their-impact` committed and pushed outline 0127 at 15:21:39/43; the braid 0127 (Small skill rules) on `braid/0127-small-skill-rules-no-reflex-rebase-ids` committed its brief at 15:22:23, so its `braid new` ran while the other 0127 folder existed only, uncommitted, in another worktree's working tree (or the two ran within seconds).
- 0125: outline committed 15:17:05; the other coordinator's 0125 (later renumbered 0126, `plan 0126` at 15:20:27) has the same shape.

A brand-new folder in a sibling worktree is invisible to `git log`. That is the gap this item closes.

## Start here

- `src/braids/numbers.ts`: `takenIds`, the one place that decides what is taken.
- `src/commands/edit.ts` (`prepareCreate`, `newBraid`, `newStrand`): its callers.
- `test/edit.test.ts` around line 172: the existing temporary-repository tests to copy the shape from.
- `docs/cli.md` (the `braid new` and `braid strand new` rows), `docs/decisions.md` ("Numbering." paragraph at the top: a new row is `D0129.1`).

## Change

- `src/braids/numbers.ts`: `takenIds` also reads the `braids/` folder (braid folders and their strand folders, same regexes as the working tree read) of every other worktree of the repository, from `git worktree list --porcelain`. Skip a worktree whose folder is missing (prunable) or unreadable; never fail `braid new` because of one. Update the header comment.
- `test/edit.test.ts`: a temporary repository with a second worktree (`git worktree add`) holding an uncommitted `braids/0007-x/` and `braids/0003-y/B-z/`; `braid new` in the first worktree gives 0008, `braid strand new 0003` gives C. Plus a regression that a remote branch's number is still skipped if not already covered.
- `braid check`: report two braids with the same number and different folder names on different branches (local or remote-tracking tips) as a warning, if that is cheap: one `git for-each-ref` plus one `git cat-file --batch` (or `ls-tree` per ref) over `braids/`; measure on this repository (365 refs) and keep it only if it adds under about 0.5 s to `braid check`. Otherwise leave it out and give the measurement in report.md. A renamed slug of the same braid on two branches (same number, different slug, one merged later) is the likely false positive; say how it is handled.
- `docs/cli.md`: the `braid new` and `braid strand new` rows say what "free" means (the working tree, every worktree of the repository, and the history of every local and remote-tracking branch after a fetch). Add the `braid check` warning if built.
- `docs/decisions.md`: one row `D0129.1`, with the reason (collisions came from sibling worktrees' uncommitted folders; reading remote branches was already in place). Its dated line in `docs/decisions-history.md`'s decision log, as the Numbering paragraph says.

## Already decided

- braid doesn't fetch more than today (`fetchRemotes` as is) and doesn't ask GitHub for open PRs.
- Folders in another clone (another machine) that are neither committed nor pushed stay invisible; that is accepted and goes in the docs line.
- No lock file or reservation scheme.
- Related to 0127 (Small skill rules, on `braid/0127-small-skill-rules-no-reflex-rebase-ids`) and 0128 (The Questions panel shows newest first): parallel fast lanes, no shared files.

## Out of scope

- Renumbering the existing duplicate 0127 (the PM's call).
- `.agents/skills/`, `AGENTS.md`, `BRAID.md`.

## Completion

- [x] `braid new` and `braid strand new` skip numbers and letters held only as uncommitted folders in another worktree of the repository
  Proof: the new test in `test/edit.test.ts` fails on `main`'s `takenIds` (run it once before the change, output in the log) and passes after; the existing remote-branch tests still pass.
- [x] A missing or prunable worktree doesn't make `braid new` fail
  Proof: a test that removes a worktree's folder without `git worktree prune`, then runs `braid new` successfully.
- [x] The cost of the worktree read is known
  Proof: report.md gives `braid new --no-fetch` wall time on this repository (77 worktrees) before and after, 3 runs each, same machine.
- [x] `braid check` warns about one number on two branches, or report.md says why not, with the measurement
  Proof: either a test with two branches holding `braids/0005-a` and `braids/0005-b` that shows the warning (and none for one folder on two branches), plus the timing; or the timing that ruled it out.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes (the picker's suggestion plus what the worker judges affected; never the full suite locally)
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
