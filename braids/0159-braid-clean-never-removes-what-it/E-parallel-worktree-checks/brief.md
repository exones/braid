---
id: '0159/E'
title: "Parallel worktree checks"
status: To Do
labels: ["kind:task", "tier:M", "experiment"]
dependencies: ['0159/A', '0159/B', '0159/D']
order: 28
---

## Goal

The whole-project dry run of `braid clean` takes 10–20 s in a big project (about 90 worktrees with large submodules) by running the per-worktree git checks in a bounded pool of async git calls, with the keep/remove decisions and the output order exactly as before. First half of leftover 2026-12-12-ushq (read it with `braid inbox show 2026-12-12-ushq`).

Expected size: about 300 lines in 4 files.

## Start here

- Leftover 2026-12-12-ushq, and 0155's report and log (`braids/0155-braid-clean-is-quick-and-says-what-it/`): what was measured, the synthetic fixture `run/measure.ts`, and why the big project wasn't.
- `src/braids/remove-worktree.ts`: `worktreeUnsafe`, `submoduleUnsafe`, `worktreeKept`: synchronous and interleaved with the decisions.
- `src/commands/clean.ts`: where each worktree is judged and the progress lines from 0155.

## Change

- Decide "keep" from facts already in hand first; then run the remaining per-worktree checks in a pool of 4–8 async git calls; print the results in the same order as today; keep progress lines so no stretch is silent for more than about 5 s.
- Shared: `worktreeUnsafe` / `worktreeKept` (`src/braids/remove-worktree.ts`), also used by `braid start` and accept's cleanup: keep a synchronous form or move every caller, and say which in the report.

## Already decided

- The speed work changes no keep/remove decision; never trade away a never-lose-work check (0159/A–D's tests stay green unchanged).
- The everix project is the big-project reference: dry runs only, never `--yes`, nothing written, its checkout read-only. Fixtures for `--yes`.
- Related to 0088 (braid tidies up after itself in T3): 0088/B cuts clean's T3 calls; this strand changes only the git checks. Whichever merges second merges `main` and keeps both.

## Out of scope

- The item-only read for `braid clean <id>` and the read's progress lines (0159/F).

## Plan

- Pool of 6 worker threads (`src/braids/worktree-checks.ts`) running the same synchronous `worktreeKept`; `worktreeKept` itself unchanged and synchronous for `braid start` and accept's cleanup.
- A dry run reads twice: pass 1 finds which worktrees get checked and hands each to the pool at once; pass 2 reuses pass 1's read, takes the answers from the pool and prints the same lines in the same order. `--yes` stays sequential.
- Measure on everix (dry runs only): readiness table, A / A' / B interleaved 5 rounds, output compared byte for byte.

## Completion

- [ ] The whole-project dry run in the big project takes 10–20 s, with no silent stretch over about 5 s.
  Proof: like-for-like timings on the everix project, dry run only: main's build and this branch's build alternated, 3 runs each, median and spread, machine load noted before each pair, the same checkout state for both (a readiness table first: builds, worktree count, T3 state, load). The progress lines' timestamps show the longest gap.
- [x] Keep/remove decisions are identical to main.
  Proof: the dry-run outputs of main and this branch on the everix project, sorted the same way, diff empty apart from timings; the comparison shown to fail on a planted difference (a fixture worktree made dirty on one side).
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
