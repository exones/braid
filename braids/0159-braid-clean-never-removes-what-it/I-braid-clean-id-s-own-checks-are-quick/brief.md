---
id: '0159/I'
title: "braid clean <id>'s own checks are quick"
status: To Do
labels: ["kind:story", "tier:M", "experiment"]
dependencies: ['0159/H']
order: 67
---

## Goal

When a strand or braid finishes, `braid clean <id>` cleans its own worktrees quickly in a big project: its never-lose-work checks, which take about 23 s of a 41 s `clean 0074` dry run on everix after 0159/H, come down by simple means, so `clean <id>` gets near 10–15 s. The whole-project run may stay slow. The user (2026-12-14, request tidy-cloud-z5bc): "when a strand or braid finishes, cleaning its own worktrees must be quick; the global run may stay slow."

Expected size: about 150 lines in 3 files.

## Start here

- 0159/H's report.md, log and run/ files: the timings, the check pool (up to 12 workers for a one-item run), the shorter submodule check, and the remaining cost it names (about 23 git processes per worktree).
- 0159/F's and 0159/E's reports: the progress timestamps and the parallel worktree checks.
- `src/commands/clean.ts` and the never-lose-work checks it calls for each worktree and branch.

## Change

- First explain, in report.md and with measurements, why one item needs about 23 s of checks: how many checks, on which worktrees and branches, which git commands each runs and how long each takes.
- Then cut what is plainly redundant or not needed for that item's own worktrees and branches: a git command run twice, a check whose answer another already gives, work on refs or folders that aren't the item's. Simple wins only.
- Keep progress lines: no silent stretch over about 5 s.

## Already decided

- The user (2026-12-14, tidy-cloud-z5bc): simple wins only; no caching of safety results between runs; no change to what is kept or removed (keep/remove decisions byte-identical to the base, as 0159/H showed).
- Time box: if simple changes can't bring `clean <id>` on everix near 10–15 s, stop, record the measurements and the reason as a leftover (`braid note`), and leave the speed box open.
- The T3 calls stay with 0088/B; this strand doesn't change how clean asks T3.
- Measure as 0159/F and 0159/H did: A/A first, machine load noted, base and branch alternated.
- The everix project is the big-project reference: dry runs only, never `--yes`, its checkout read-only; braid's own git-ignored caches in `.braid/` and the `braid-requests` fetch are allowed; `git status` and HEAD shown before and after; cold or warm cache noted.
- Don't change src/braids/cleanup-request.ts (0159/C comes after 0158).

## Out of scope

- The whole-project run's speed.
- How clean asks T3 (0088/B).
- The cleanup request (0159/C).

## Completion

- [x] report.md explains where a one-item run's check time goes.
  Proof: per check and per git command, counts and durations from an everix `clean 0074` dry run (or another named finished item with worktrees), with the progress-line timestamps.
- [ ] `braid clean <id>`'s checks take less time, or report.md says why simple changes can't, with a leftover.
  Proof: like-for-like timings of `braid clean <id>` (dry run) on everix, 0159/H's merge and this branch alternated, an A/A pair first, at least 3 runs each, median and spread, load and cache state noted, a readiness table first; the verdict faster, slower or can't decide. If not near 10–15 s, the leftover's handle and what is left (which check, how long).
- [x] It keeps and removes exactly what it did before.
  Proof: the everix dry-run outputs of the base build and this branch for the item, diff empty apart from timings; the item-vs-whole fixture test passes; a test per check changed that it still keeps the folder on its known bad case (dirty, unpushed, stash, local tag, submodule, held by another thread).
- [x] No silent stretch over about 5 s in `braid clean <id>`.
  Proof: progress-line timestamps from the everix runs.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.

## Plan

1. Trace every `git` process of an everix `clean 0074` dry run (`GIT_TRACE2_EVENT`) with the base build (1c5f2c5c): counts and durations per command and worktree.
2. Cut only what another check already answers: the worktree status recursing into submodules checked just before (`--ignore-submodules=dirty`), and the second HEAD-on-remote walk of a moved submodule pointer.
3. Tests for the cases these rely on; then time `clean 0074`, base and branch alternated with an A/A pair, 5 rounds, and compare outputs.
