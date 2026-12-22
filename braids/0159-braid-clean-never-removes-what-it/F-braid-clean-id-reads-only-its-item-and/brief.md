---
id: '0159/F'
title: "braid clean <id> reads only its item, and says what it reads"
status: To Do
labels: ["kind:story", "tier:M", "experiment"]
dependencies: ['0159/E']
order: 29
---

## Goal

`braid clean <id>` takes a few seconds in a big project because it reads only that item (its worktrees, branches, PR and recorded threads), and every slow read prints a progress line: the read before the worktree checks (T3, GitHub, the worktree list) and `braid accept --merge`'s mergeability wait. Second half of leftover 2026-12-12-ushq and leftover 2026-12-12-ivmg (read both with `braid inbox show <id>`).

Expected size: about 350 lines in 6 files.

## Start here

- Leftovers 2026-12-12-ushq (part 2) and 2026-12-12-ivmg.
- `src/commands/clean.ts`: `cleanRun`, `worldOf` and the call to 0152's `read()`, which builds every card from one project-wide read.
- The read in `src/board/` that `read()` uses (T3, GitHub, branches), and `src/commands/accept.ts`'s mergeability wait.

## Change

- A per-item read path for `braid clean <id>`: no other items, no project-wide GitHub or T3 reads, no cleanup-request rebuild (a whole-project run still does that).
- T3: find what clean asks T3 for (every thread, or only the item's), and why that read can take 60 s and time out while `t3` thread lists answer quickly; then make `braid clean <id>` ask T3 only for that item's recorded threads (and the T3 worktree list the keep rules need). Seen by the PM in the everix project with braid 5522828: `braid clean 0085 --yes` worked, then `braid clean 0086 --yes` and `braid clean 0087 --yes` right after each printed "T3 could not be read (T3 didn't answer within 60 s)" and kept the review checkouts; 0155's live check saw the same timeout on a loaded machine. Write the cause in the log before the fix. "T3 unreadable → keep" stays the safe default.
- Progress lines for each part of the read and for accept's mergeability wait, so no stretch is silent for more than about 5 s.
- The whole-project dry run's remaining time, taken over from 0159/E (PM, soft-pencil-7ung): after E's pooled checks it takes about 85 s on everix (main 120 s), with the longest silent stretch 12.9 s. About 55 s is reading plus T3 and git calls outside the checks, about 12–20 s of the second pass is per-worktree work that isn't a check and whose cause wasn't found, and the first pass blocks the heartbeat in synchronous git calls (leftover 2026-12-13-wxjr, read it with `braid inbox`). Find and cut what you can within this strand's read path; what belongs to 0088/B's fewer `t3` calls stays there, and report.md says which.
- Shared: the board's read (`read()`), used by the board and every reading command: add a second path, don't change the whole-project one.

## Already decided

- `braid clean <id>` keeps and removes exactly what the whole-project run would keep and remove for that item.
- The everix project is the big-project reference: dry runs only, never `--yes`, nothing written. Fixtures for `--yes`. Allowed there (PM, curly-kitten-hwi5): braid's own git-ignored caches in `.braid/` and the `braid-requests` fetch; no request or record opened or changed, tracked files and `git status` unchanged (shown before and after), cold or warm cache noted in each timing table.

- Related to 0088: 0088/B cuts the number of `t3` calls; this strand narrows what `braid clean <id>` asks T3 for. Coordinate through the coordinator if both touch the same functions.

## Out of scope

- The pooled worktree checks (0159/E).

## Plan

1. Item read path: `readItem` in `coordinate.ts` (its own braid files and branches, GitHub's plain PR list, T3's list plus `show` for running threads and the braid's own recorded threads); `clean <number>` uses it, the whole-project run keeps `read()`. Cause of the T3 timeout goes in the log first (done).
2. Cut what the dry run asks T3 twice: one memo for `thread show` answers (failures included, parents of records once), one prefetch of the records and their parents, and the same short cache for the item loops as for the read.
3. Progress: a line for each part of the read; a heartbeat in a worker thread (the main thread is blocked in git calls); a line before each wait for accept's mergeability.
4. Measure on the everix project (dry runs only), interleaved A / A' / B, readiness table first; record in `run/`.
5. Tests (`test/clean-item.test.ts`), docs, gate, report.

## Completion

- [ ] The whole-project dry run in the big project takes 10–20 s, with no silent stretch over about 5 s (moved here from 0159/E by the PM, soft-pencil-7ung).
  Proof: like-for-like timings on the everix project, dry run only: main's build and this branch's alternated, at least 3 runs each with an A/A pair, median and spread, load and cache state noted, the same checkout state for both (a readiness table first: builds, worktree count, T3 state, load). The progress lines' timestamps show the longest gap. If the target isn't reached, report.md names what is left and whose it is (0088/B or later).
- [ ] `braid clean <id>` takes a few seconds in the big project.
  Proof: like-for-like timings of `braid clean <id>` (dry run) on the everix project for one item with worktrees, main's build and this branch's alternated, 3 runs each, median and spread, load noted, a readiness table first (builds, item, worktree count, T3 state).
- [x] It decides the same as the whole-project run for that item.
  Proof: a test that compares the item run's lines with the whole-project run's lines for that item on a fixture; the everix dry-run outputs of main and this branch for the item, diff empty apart from timings.
- [x] `braid clean <id>` asks T3 only for its item's threads, and doesn't time out where T3 answers thread lists quickly.
  Proof: the cause of the 60 s timeout in the log, measured (which call, how long); a test through the `T3Runner` seam that `clean <id>` asks only for the item's threads; three `braid clean <id>` dry runs in a row on the everix project with no T3 timeout (load noted), and a test that an unreadable T3 still keeps the folders.
- [x] No silent stretch over about 5 s in clean's read or accept's mergeability wait.
  Proof: progress lines with timestamps from a big-project dry run; a test that a slow fake read and a slow mergeability answer print progress.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
