---
id: '0088/U'
title: "only BRAID.md's front matter turns the hourly clean on"
status: Planned
labels: ["kind:task", "tier:S"]
dependencies: ['0088/T']
order: 39
---

## Goal

An example or a code block in a project's `BRAID.md` can't turn the board's hourly clean on; only a `clean-sweep: on` in its front matter does. And clean's lines about a moved folder help the user keep what they have. The live check of the early PR #706 at ac4742ea passed and found these; this strand goes into `main` right after #706, in an early PR of its own.

Expected size: about 150 lines in 6 files, most of it tests.

## Start here

- `src/board/sweep.ts`: `sweepSetting`, `closing`, `broken`, `sweepOff`; its other reader is `src/commands/doctor.ts`.
- `src/braids/remove-worktree.ts`: `goneKept`, `dropGoneRecord`, `recordsOf`.
- `docs/board.md`, "Turning it on and off"; `docs/cli.md`, "What it never removes"; `docs/getting-started.md`; D0088.3 and D0088.5 in `docs/decisions.md`.
- `test/board-sweep.test.ts`, `test/doctor.test.ts`, `test/clean-gone.test.ts`.

## Change

1. **`on` counts only in the front matter.** `sweepSetting` reads every line of the file, so an example below the front matter turns the clean on. That was harmless while on was the default. From now on `on` counts only as a top-level key of the front matter, not in a comment, a nested map or a block text there. `off`, an unknown value and a misspelt key go on counting wherever they count today, so whatever is unsure stays off. `braid doctor` says the same as the board does.
2. **The advice names the commit.** Where a gone folder's record is kept because a commit depends on it, the line that offers `git worktree prune` names that commit (short id) and says that pruning leaves it on no branch. The public text (the cleanup request) may name the commit, no path.
3. **Only if small:** a checkout moved by hand with only unstaged changes keeps git's record. Today its commit is safe, so the record goes; the files stay, but git no longer works in them. A folder deleted by hand looks the same from the record, and its record must still go. What tells them apart is a folder whose `.git` file points at this record: look for one among the folders directly beside the recorded place, no wider. When it is there, the record, the branch and braid's record stay, and the line names the folder. A folder moved elsewhere can't be seen; the docs say so. If this takes more than about 40 lines of code, stop at 1 and 2 and put it under "For later items".

## Failure modes

- 1: a `BRAID.md` with Windows line endings, a byte order mark, a quoted key or `on` with a comment after it: what turned the clean on in the front matter before still does, or stays off as before; nothing new turns it on.
- 1: `on` in the front matter and `off` in the text below: off, as today.
- 3: a folder beside it that can't be read is no proof either way and must not stop the run; the look must not cost a walk of large folders.

Regression tests: an example in a code block and a plain line below the front matter don't start a sweep, and `braid doctor` calls it off; the same line in the front matter does; `off` below the front matter still wins. The advice names the commit. For 3, through `braid clean --yes`: a folder moved to beside its old place with an unstaged change keeps its record, and one that was deleted loses it. Those that guard a change are red on the code before, shown by a draft PR with only the test files, closed afterwards.

## Already decided

- The PM, 2026-12-24: only the front matter turns the clean on, `off` may go on counting anywhere; points 2 and 3 only if small; the strand goes into `main` in its own early PR, and #706 keeps its head.
- The limits on this PC until the PM says otherwise: no local test run, gate or build beyond `npm run typecheck`, not one test file; CI runs the tests; stop no process, list or watch no processes, no command loops or bursts, no clean over a real project, dry run included, never `--own-artifacts`. The real T3 database is read-only. Never touch drive F:.

## Out of scope

- A moved folder linked back to its old place, and an `on` that was removed in one copy of `BRAID.md` while the other still has it: leftovers.
- What clean does when git's list of worktrees can't be read (leftover 2026-12-24-ckyu).

## Plan

1. `sweepSetting`: `off` and unknown values are read over the whole file as today; `on` counts only from an unindented key line between the front matter's `---` lines. `SWEEP_NOT_ON` says "front matter".
2. `goneKept`: the commit case of the line ends with the short commit id that pruning would leave on no branch.
3. `goneKept`: a record that would go stays when a folder directly beside the recorded place has a `.git` file naming it; about 15 lines, so it is done here.
4. Tests first (`board-sweep`, `clean-gone`, `doctor`), pushed alone to a draft PR on the old code for the red proof; then code and docs. No test runs here; CI runs them.

## Completion

- [x] Only a top-level `clean-sweep: on` in the front matter of `BRAID.md` turns the hourly clean on; `off` counts anywhere, as before
  Proof: tests that CI ran, named in report.md; the example below the front matter red on the code before.
- [x] A line that offers `git worktree prune` for a record a commit depends on names the commit
  Proof: a test that CI ran, named in report.md, red on the code before.
- [x] A checkout moved by hand to beside its old place keeps git's record, or report.md says why this was left for later
  Proof: a test that CI ran, named in report.md, or the entry under "For later items".
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] CI's full suite is green on Windows and Ubuntu on the final code (local tests stopped by the user on 2026-12-23)
  Proof: the link to that run in report.md, which also says that the local gate didn't run.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
