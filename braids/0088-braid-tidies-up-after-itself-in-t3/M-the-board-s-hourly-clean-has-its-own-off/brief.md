---
id: '0088/M'
title: "The board's hourly clean has its own off switch"
status: Planned
labels: ["kind:story", "tier:S"]
dependencies: ['0088/K']
order: 32
---

## Goal

Someone who doesn't want braid to delete checkouts by itself can turn off the board's hourly clean for a project, and nothing else, with one line in `BRAID.md`. Today the only ways are to sign the board out of T3, to set `access: cli`, or to start it with `--no-pause`, and each turns off other things too.

Expected size: about 100 lines in 6 files, tests and docs included.

## Start here

- `src/board/sweep.ts` (`sweeper`): starts `braid clean --yes` as a child process, at most hourly per project (0088/G).
- `artifactsKeep` in `src/braids/artifacts.ts`: how `artifacts-keep:` is read from the checkout's BRAID.md and from `origin/<main>`, so that an off switch holds as soon as either has it.
- `docs/board.md` "Clean sweep"; `docs/cli.md` "braid clean"; where the other BRAID.md settings are listed.

## Change

- BRAID.md front matter `clean-sweep: off` (or `on`, the default when absent): with `off` the acting board starts no clean for that project. `off` holds when the main checkout's BRAID.md says it, committed or not, or the one on `origin/<main>` does.
- Read right before a sweep would start, so a change takes effect without a restart of the board. Not on the board's read path, and no git process on every wake step: only when a sweep is due.
- A value braid doesn't know, or a BRAID.md that can't be read, counts as off, with one line on standard error saying why.
- The board says once on standard error that the project's sweep is off. `braid doctor` says it too, if one line there is enough.
- A `braid clean` someone runs is unchanged.
- Every line of a copy that sets `clean-sweep` counts, the body's too and with the key quoted, and any `off` or unknown value wins (the coordinator, 2026-12-23, after review): no front matter parsing.
- The default when neither copy says anything is kept in one place, so that "off unless `clean-sweep: on`" would be a small change.
- A finished item's recorded child with a scheduled wake-up doesn't count as stopped (leftover 2026-12-23-1s9e): a row of T3's `scheduled_tasks` with `enabled = 1` for the thread, with a `next_run_at` or a schedule type other than `once` (`src/t3/thread-folders.ts`), so its folder, and the item's worktree and branch, stay. A one-off that ran (`once`, no `next_run_at`) doesn't count. The table joins the required layout and the test store; `docs/cli.md` and 0088/K's row in `docs/decisions.md` say it.
- `docs/board.md` "Clean sweep" gets a short part "Turning it off": this setting; and for every project at once `braid t3 set` with `access: cli` (check the exact command, and say what else it changes).

## Already decided

- The PM, 2026-12-23: the early PR into `main` states what the hourly clean removes by itself and how to turn it off.
- The coordinator, 2026-12-23: a BRAID.md setting like `artifacts-keep:`, because the project's other clean settings live there, instead of a new command or a machine-wide file. The sweep stays on by default, as 0088/G was agreed.
- The PM, 2026-12-23: the hourly clean stays on by default and an unknown value of `clean-sweep` counts as off; the user confirms the default at the merge into `main`.
- The PM, 2026-12-23: the scheduled wake-up rule is part of this strand.

## Out of scope

- What clean removes or keeps; an automatic change to any project's BRAID.md, this repository's included.

## Plan

1. `src/board/sweep.ts`: `sweepOff(root, main)` reads BRAID.md in the main checkout and on `origin/<main>`; the sweeper asks it only when a sweep is due, holding the one slot while it reads. The default is one constant.
2. `braid doctor`: one line when the sweep is off.
3. `src/t3/thread-folders.ts`: a sign of being busy from `scheduled_tasks`; the test store gets the table.
4. Tests first against the old build, then docs (`board.md`, `cli.md`, `getting-started.md`, `decisions.md`), gate on the reached test files, report, PR.

## Completion

- [x] With `clean-sweep: off` in the main checkout's BRAID.md, or on `origin/<main>`, the board starts no sweep for that project and still sweeps another one; without the line it sweeps as before
  Proof: tests on `sweeper` with a fake run, counting the starts; the first two fail on the code before this strand.
- [x] An unknown value or an unreadable BRAID.md starts no sweep and says why; adding or removing the line takes effect at the next due sweep without a restart
  Proof: tests, as above.
- [x] An enabled scheduled task, with a next run or a webhook's without one, keeps a finished item's recorded child's folder and the item's branch; a disabled one, and a one-off that ran, don't
  Proof: tests on the synthetic T3 store; the first fails on the code before this strand.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated (`docs/board.md`, `docs/cli.md`), or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts; while the PM's load rule holds, only the test files the change reaches, and CI on the pushed head as the full run.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
