---
id: '0088/W'
title: "braid clean ends with a table of what is left"
status: Planned
labels: ["kind:story", "tier:M"]
dependencies: ['0088/I']
order: 38
---

## Goal

`braid clean` ends with a short table of what is left, so the user sees at a glance which agent's folder stays, since when, how big it is and why. For example (made-up data):

```text
Left: 4 folders, 6.3 GB

Agent     Item    Since       Size    Why it stays
worker    0012/B  2 days      2.9 GB  its item isn't finished
reviewer  0012/A  6 hours     2.9 GB  a change that isn't committed
checker   0031    3 days      0.5 GB  its commit is not on the remote
unknown   -       2 weeks     ?       not a braid folder
```

Expected size: about 350 lines in 6 files, half of them tests.

## Start here

- `src/commands/clean.ts`: `Out`, `mark`, `finish`; `.braid/leftovers.json`, which already holds each kept folder with reason, item and size for `braid doctor` and the board.
- `~/.braid/sizes.json` and its limits (`docs/cli.md`, "Speed and progress").
- Leftovers 2026-12-24-efra, 2026-12-24-3bic, 2026-12-24-b1cn, 2026-12-24-gxrf, and part 2 of 2026-12-28-9pn6.

## Change

- The table at the end of every run, dry or not, of an item, a braid or the project: agent (from the record, else from the thread's title, else `unknown`), item, since when (the thread's last run, else the folder's own time), size, why in a few plain words. Largest first. The long line of each folder, with its path and what to do, stays above it. The folders of running work are one summary line, not rows.
- Sizes: from `~/.braid/sizes.json`, measured within today's time limits, `?` when not measured yet. A checkout's size also counts its part under the repository's `worktrees/<name>`, above all the submodules' copies (up to 1.15 GB each in one project).
- The four texts of the leftovers: the `git worktree prune` advice says that it drops the record of every missing folder; it names the commit that would be left on no branch also for a locked record and an away drive; a record branch that points at a missing commit is named instead of git's raw message; `braid doctor` says plainly when the hourly clean is on.
- The reason of a folder on a `pm/…` branch, in a detached `plan-*` folder or on a `braid/…` branch no item owns says what is true, not that another item's rules decide (from 0088/P's review, carried over from the dropped 0088/L).

## Already decided

- The user, 2026-12-29 (wooden-chair-ozt6, "A"): "`braid clean` shows what is left as a short table: agent, item, since when, size, why it stays."
- The table is for the terminal. The public cleanup request keeps its own form and names nothing it doesn't name today.
- Nothing is removed that isn't removed today.

## Out of scope

- The board's leftovers note and `braid doctor`'s list, beyond the one line on the hourly clean and the fuller size.

## Completion

- [ ] Every `braid clean` ends with the table, right for a worker, a reviewer, a checker, an unrecorded folder and an orphan folder
  Proof: tests of the whole text on a scratch repository; a run with nothing left says so in one line.
- [ ] A long title, a missing size and a narrow terminal don't break the table
  Proof: tests at 80 columns with the longest reason; the output of a dry run for one real, finished item in report.md, with nothing private in it.
- [ ] A checkout's size counts the submodule copies under the repository's `worktrees` folder
  Proof: a test in a repository with a submodule, compared with the bytes on disk.
- [ ] The four texts and the reason for unowned folders are right
  Proof: a test per text that fails on the old code.
- [ ] Docs from BRAID.md `docs` that this change makes untrue are updated (docs/cli.md, docs/board.md, the help text), or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [ ] The worker gate from BRAID.md passes
  Proof: the type check's output in report.md's Verified section; CI's full suite is the proof of the tests.
- [ ] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
