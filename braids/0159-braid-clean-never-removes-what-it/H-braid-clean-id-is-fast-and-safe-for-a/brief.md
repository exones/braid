---
id: '0159/H'
title: "braid clean <id> is fast and safe for a finished item"
status: To Do
labels: ["kind:story", "tier:M", "experiment"]
dependencies: ['0159/F']
order: 65
---

## Goal

When a strand or braid finishes, `braid clean <id>` removes the worktrees, branches and thread checkouts that belong to that item, safely and in a few seconds in a big project (everix, about 90 worktrees). The whole-project clean may stay slow; this strand is about `clean <id>` only. The user's words (2026-12-14, via the PM): "don't overcomplicate clean, even if it's a bit slow. What's important is that when a strand or braid finishes we can clean the single worktrees belonging to it; the global clean may be a bit slow because it covers a big surface."

Expected size: about 200 lines in 4 files.

## Start here

- 0159/F's report.md, log and run/ files: the item read (`readItem`), its timings (`clean 0074` 26.6 s median on everix, mostly its 9 never-lose-work checks plus about 8 s of reading) and the progress timestamps.
- Leftovers 2026-12-13-6y2d, 2026-12-12-ushq and 2026-12-12-ivmg (`braid inbox --no-fetch show <id>`): take only their `clean <id>` parts.
- `src/commands/clean.ts`: what `clean <id>` still does that isn't about its item's own worktrees, branches and threads, and which checks it runs on each of them.

## Change

- `braid clean <id>` touches only that item's own worktrees, branches and recorded threads (for a braid: its strands' too), and runs the cheapest checks that still keep the never-lose-work safety (uncommitted or unpushed work, stashes, local tags, submodules, folders others hold). Simple wins only: skip work that can't change the item's decisions, do a check once rather than twice, run the item's few checks together.
- Measure where `clean <id>`'s time goes first (log it), then cut it. If the T3 read is what stands between `clean <id>` and the target, say so in report.md: that part may come from 0088/B (fewer `t3` calls), only if `clean <id>` needs it.
- Keep progress lines: no silent stretch over about 5 s.

## Already decided

- The user (via the PM, 2026-12-14): no 10–20 s target for the whole-project dry run; it may stay at 100 s or more, with no silent stretch over about 5 s. `braid clean <id>` for a finished strand or braid: a few seconds on everix, and safe.
- No caching of safety results across runs, and no restructuring of the whole run's never-lose-work checks. The whole-run parts of leftover 6y2d stay leftovers.
- `braid clean <id>` keeps and removes exactly what the whole-project run would keep and remove for that item.
- The everix project is the big-project reference: dry runs only, never `--yes`, its checkout read-only; braid's own git-ignored caches in `.braid/` and the `braid-requests` fetch are allowed; `git status` and HEAD shown before and after; cold or warm cache noted.
- Don't change src/braids/cleanup-request.ts: 0158 is still changing it, and 0159/C comes after 0158.
- Related to 0088 (braid tidies up after itself in T3): 0088/B cuts the `t3` calls; this strand doesn't change how clean asks T3 unless the target needs it, and says so.

## Out of scope

- The whole-project dry run's speed (leftover 6y2d's whole-run parts).
- The cleanup request (0159/C).

## Plan

1. Trace a base-build `clean 0074` on everix (dry run) to see where the time goes.
2. Item read: ask T3 about another braid's folder-less record only when one signed-in list of every thread says it works or does not list it (fallback: ask all).
3. Submodule checks: one ref walk for HEAD, branches and tags; no `git` call for the stash when the files show there is none.
4. Tests per cheaper check (known bad case), then everix measurements (A/A/B, interleaved), item-vs-whole diff, docs, gate, PR.

## Completion

- [ ] `braid clean <id>` takes a few seconds on everix for a finished item with worktrees.
  Proof: like-for-like timings of `braid clean <id>` (dry run) on everix for one finished item with worktrees (0074, as F used, or another named), main's build (or F's merge) and this branch's alternated, an A/A pair first, at least 3 runs each, median and spread, load and cache state noted, a readiness table first (builds, item, worktree count, T3 state, load). If the target isn't reached, report.md names what is left (which call, how long) and whose it is.
- [x] It keeps and removes exactly what it did before, and what the whole run decides for that item.
  Proof: the everix dry-run outputs of the base build and this branch for the item, diff empty apart from timings; the existing item-vs-whole fixture test passes; a test per check made cheaper that it still keeps the folder on its known bad case (dirty, unpushed, stash, local tag, held by another thread).
- [x] No silent stretch over about 5 s in `braid clean <id>`.
  Proof: progress-line timestamps from the everix runs.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
