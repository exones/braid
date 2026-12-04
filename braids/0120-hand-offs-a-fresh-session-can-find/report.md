# 0120 report: Hand-offs a fresh session can find

## What changed

- `braid handoff <n>` (new, `src/commands/handoff.ts`): prints the newest hand-off of a braid from wherever it lives (the live resolution `braid view` uses), after a first line `Read from: <branch>  <path>`.
- `braid title` resolves the item with `loadKnownBraids` like `braid view`, so a braid that exists only on its braid branch has a title.
- `braid next` for a story says `none: <n> is a story (no strands); status <status>, <PR>` instead of "all strands done".
- `braid next` and `braid status` stop waiting on T3 after 60 s (T3 then reads as unavailable, with a note).
- Skills: `handoff.md` (report line `hand-off written at <commit> on <braid branch> (<n> <title>): <file>`; the fresh-session message runs `braid handoff <n>`), `braid-pm/SKILL.md` (the quoted line), `resuming.md` (points at `braid handoff`).
- Docs: `docs/cli.md`, the CLI help, `docs/decisions.md` (D0120.1).

## Why

The hand-off file is committed only on the braid branch, so `read braids/<n>/handoffs/<file>` didn't resolve on the main checkout where fresh coordinator sessions start. `braid title` and `braid next` also misbehaved for a braid that lives only on its branch.

## The hang

Not reproduced. On the main checkout of this repo (3566 refs), `braid next 0119` took 28 s and `braid next 0104` about 30 s, as the coordinator measured. Per phase (`read()`'s inputs): GitHub 11.0 s, T3 4.8 s (in parallel), braid branches 4.3 s, signals 0.55 s, plans 0.15 s; requests 0.24 s, branch listing 0.07 s. Each `gh` and `t3` call already has a 30 s timeout, but T3's read makes several calls, so their total was unbounded. The fix bounds that read, which is the likeliest source of a stall past 2 minutes (inferred, not seen). The 28 s itself is not fixed (out of scope).

## Impact

- `titleCommand` now also finds braids on branches and `plan/` branches; its callers (`braid title`, launch paths that print titles) see the same result for working-tree braids. An unknown id still gives `no item <id>`.
- `nextCommand` output for a story changes (was `none: all strands of <n> are done`); anything parsing that line for a story sees the new text. Goals are unchanged.
- `read()` (shared by `status`, `next`, `start`, `clean`): T3 read bounded to 60 s; `Sources.t3Limit` is optional, so other callers are unchanged. A reused read (`braid clean`) is untouched.

## Docs checked

Updated: `docs/cli.md`, the CLI help (`src/cli.ts`), `docs/decisions.md`, `docs/braids-format.md` (`braid next` for a story; review round 1). Unchanged: `README.md`, `docs/getting-started.md`, `docs/board.md`, `docs/autonomy.md`, `docs/development.md`, `docs/roadmap.md`, `docs/npm-distribution.md` (none describe these commands or the hand-off message).

Fresh-session message now: `Fresh session for braid <n>. Reread your skills (braid), run braid view <n> and braid handoff <n> (prints the newest hand-off, <file>, from wherever the braid lives, so it works on the main checkout; only that one, not the older ones); continue from its next step; …`

## Verified

- `braid title 0119 --role coordinator` on this checkout (before: `error: no item 0119`): prints `🧠 braid 0119 coordinator: Skills are self-contained`, 2 s.
- `braid next 0119` (before: `none: all strands of 0119 are done`): `none: 0119 is a story (no strands); status In Progress, PR #459 open`, 28 s.
- `braid handoff 0104` on this checkout (the hand-off lives only on its braid branch): prints `Read from: braid/0104-fast-fixes-and-bounded-threads  braids/0104-…/handoffs/2026-12-03T1957Z-reset.md`, then the file.
- `node --test test/branch-only.test.ts test/coordinate.test.ts test/braids.test.ts test/cli.test.ts`: 40 tests, 40 pass. `test/branch-only.test.ts` (new, 5 tests, each with a 60 s timeout) covers title, next for a branch-only story and goal, the T3 limit with a never-answering T3, and handoff picking the newer of two files from the branch.
- `pwsh -NoProfile -File scripts/Test-DocsGate.ps1`: passed. `braid check`: OK.

## Assumed or not checked

- inferred: the T3 read's stacked calls caused the >2 min hang; not reproduced, so the bound is unproven against it.
- not checked: the full suite and lint (CI runs them); the new tests were not run against the old code (the old `no item` and "all strands" outputs were measured on real data above).
- not fixed: `braid next` still takes about 28 s here (GitHub 11 s is the largest part).

For later items: none.
Needs the user: this PR changes skills (`.agents/skills/`); merge it yourself.
