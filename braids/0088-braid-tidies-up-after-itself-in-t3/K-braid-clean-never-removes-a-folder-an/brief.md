---
id: '0088/K'
title: "braid clean never removes a folder an idle T3 thread still has"
status: Planned
labels: ["kind:story", "tier:L"]
dependencies: ['0088/H']
order: 30
---

## Goal

`braid clean` never removes a checkout that a T3 thread still has, whether the thread runs or not. Today it can: its check "T3 lists it as the checkout of thread …" reads the folder from T3's thread list, and the real list names none (0 of 50 rows on 2026-12-23). So only a running thread protects its folder. An idle thread's clean, pushed checkout can go, and the user or agent who comes back to it finds it gone. Leftover 2026-12-23-g2uu.

Expected size: about 250 lines in 6 files, tests included.

## Start here

- `src/board/t3.ts`: `checkouts`, built from `worktreePath` on the list rows and from the running threads (`occupied`).
- `src/commands/clean.ts`, every place that trusts it:
  - `othersOf`: a recorded child's folder (the leftover's case; needs an old record that points at it);
  - `rest`: an unrecorded `t3-*` checkout. This is wider than the leftover: no record is needed, only a clean checkout whose HEAD is on `origin/<main>`, such as an idle thread that has not committed yet;
  - `finishedWhy`: a PM or planning worktree;
  - `listedFor`: an orphan folder, and the worktree of an item whose PR was closed.
- `src/t3/live.ts`: `liveThreads` already reads the folder per thread, but only for the live statuses, which leave out idle and finished threads.
- 0097/B (braid clean ends in seconds, PR #656), which rebuilds clean's T3 reads (`src/t3/read.ts`, a signed-in `thread show`).
- 0085/B, 0159/A and 0159/B in `braids/`, and `docs/decisions.md` D0159.1 and D0159.5, which claim the protection.

## Change

- Before clean removes a checkout, it knows for certain that no T3 thread, subagents included and in any state, has it: T3's folder for each candidate thread comes from a source that really names it (a read per thread over the sign-in, or T3's store through `src/t3/store.ts` from 0088/E). Choose by certainty first, then time, and log the choice as `Decided:`.
- A folder is kept when that can't be read, with one line saying so. Signed out counts as can't be read.
- What counts as "still has it": a thread that isn't archived or deleted. A finished item's own recorded worker and reviewer children still go, as today; otherwise clean would keep every finished checkout for good.
- The whole-project run stays within 0097/B's time limits: ask only about folders clean is about to remove.
- Every place that reads a folder from T3's list is changed, not only the ones above: search for `checkouts` and `worktreePath` and list what you found in report.md.
- A recorded child whose thread is queued, preparing, starting or waiting counts as going on, like a running one (`reviewThreads` checks only `running` today; use `LIVE_STATUSES`), and its item branch stays too. Leftover 2026-12-22-uln9.
- `docs/cli.md`, `docs/roadmap.md` and D0159.1 and D0159.5 say what is really checked.

## Already decided

- The PM, 2026-12-23: this goes ahead of 0088/D, and builds on 0097/B once that is in `main`; if it isn't there when 0088/J has merged, on 0097's braid branch.
- The PM, 2026-12-23: the tests use a thread list as T3 really gives it, with no folder in any row. If a folder can't be known, clean keeps it and says so.
- The board's hourly sweep (0088/G) runs the same code by itself, so 0088's final PR doesn't merge without this strand.
- Until it is in, agents clean only by item id, never the whole project.

## Out of scope

- Half-deleted worktrees (0088/I); time limits and step names in clean (0097); folders that only finished records hold (0088/L), which comes after this and lets clean delete more.

## Failure modes and required tests

- The fake T3 list in the tests names folders the real one doesn't: the tests use rows shaped like the real list (no `worktreePath`), or they prove nothing.
- An idle top-level thread, an idle subagent, a thread of another project, and a settled thread, each on a clean pushed checkout: kept, on each of the paths above.
- A read that fails, times out or is signed out: everything it would have protected is kept.
- A finished item's recorded children, idle after their last run: still removed; one queued, preparing, starting or waiting: kept, with its branch.

## Completion

- [ ] With rows shaped like T3's real list, clean keeps the checkout of every thread that isn't archived or deleted, on every path that removes a folder
  Proof: the tests above; each fails on the code before this strand.
- [ ] A finished item's own recorded children's checkouts still go
  Proof: a test, and the existing clean tests.
- [ ] A read-only dry run on agento before and after: the folders it would remove, and which of them a thread still has
  Proof: both lists, without local paths, under report.md's Verified.
- [ ] Docs from BRAID.md `docs` that this change makes untrue are updated (`docs/cli.md`, `docs/roadmap.md`, `docs/decisions.md`), or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [ ] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts; while the PM's load rule holds, only the test files the change reaches, and CI on the pushed head as the full run.
- [ ] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
