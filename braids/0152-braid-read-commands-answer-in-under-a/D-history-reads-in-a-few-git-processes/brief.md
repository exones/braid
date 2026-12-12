---
id: '0152/D'
title: "History reads in a few git processes: status and facts"
status: To Do
labels: ["kind:task", "tier:M", "experiment"]
dependencies: ['0152/A']
order: 40
---

## Goal

`status <n>` (about 165 `git log` and 165 `git show` today, 27 s) and the other history readers (`facts`, `log`, `decisions`) read history in a few git processes: one `git log` walk over all the paths they need and one `cat-file --batch` for the file versions.

Expected size: about 350 lines in 6 files.

## Start here

- `src/board/done.ts`: the synchronous `log --follow` per file (around line 51) and `show` per version (line 61); its async twin below (line 102) already walks history once with `log -M -l0 --name-status`.
- `src/commands/braids.ts` (`status`), `src/commands/facts.ts` (one `show` per file of the PR head), `src/commands/decisions.ts`, `src/commands/logs.ts`.
- 0152/A's trace switch for what remains.

## Change

- The synchronous history readers use one history walk (as the async reader does) and `catBatchSync` for the versions they show.
- Lower the budgets of the changed commands in 0152/A's process-budget test.
- Shared: `src/board/done.ts`, used by the board (its async path stays as it is unless sharing the parser is simpler).

## Already decided

- Rename following stays: a file renamed in history (a braid folder renamed, a strand moved) is still followed as `--follow` follows it today, checked with a test on a renamed folder.
- Starts after 0151 has merged into `main` and `main` has been merged into the braid branch (it may touch `src/braids` readers that 0151 changes).
- Output unchanged, checked with 0152/A's output check.

## Out of scope

- Tree and inbox reads (0152/C), GitHub calls (0152/E).

## Completion

- [x] `status <n>`, `facts`, `log` and `decisions` start a number of git processes that doesn't grow with the braid's history
  Proof: the process-budget test with lowered budgets; the benchmark's counts for `status 0150` on this repository (about 330 before) and for the fixture's largest braid.
- [ ] Those commands answer in under 1 s on this repository and the fixture, without GitHub (gh off the PATH or the cache of 0152/E, whichever is in by then)
  Proof: 0152/A's benchmark, before and after, after an A/A run; the after medians in report.md, with how gh was handled.
- [x] Output unchanged, renames included
  Proof: 0152/A's output check on both repositories, no differences; a test on a braid whose folder was renamed passes before and after.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.

## Plan

Measured first: `status 0150` here starts 165 `log --follow` and 165 `show`, all from the async batch's fallback (the whole-history log pairs renames across all files, so a brief whose first Done version is an add is re-read with its own `--follow`). The fallback now runs only when the commit that added the brief also deleted or renamed a file. `facts` and `recap` read the briefs and logs at the PR head with one `git cat-file --batch` each. The synchronous `doneDate` stays (no caller of it runs on the CLI paths). Budget for `status` lowered to its exact count. Checked by: Done dates equal the `--follow` reader's on both repositories (run/done-dates-equal.mjs), a test with a commit that deletes a brief and adds two near copies, the output check, and an A/A benchmark.
