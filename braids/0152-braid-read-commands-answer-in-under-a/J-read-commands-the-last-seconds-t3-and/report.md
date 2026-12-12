# 0152/J report: the last seconds: T3, network reads and one-process listings

## What changed

- `status` no longer asks T3 on every run. `src/board/t3cache.ts` (new) wraps the T3 runner for `thread list` and `thread show` with a 30 s cache in `.braid/t3-cache.json` (the same idea as GitHub's, 0152/E); `--fresh` asks T3 now and stores the answer. Only `braid status` wraps its runner (`t3CacheMs` in `src/commands/coordinate.ts`); launch, clean, notify, answering and the board ask T3 as before. A batched `thread list` was not an option: it has no worktree, branch, pending count or active run, and it costs 1 s by itself.
- `requests` no longer asks origin on every plain read. `src/board/fetchcache.ts` (new): no `ls-remote` or `fetch` when the last good fetch of `braid-requests` is under 30 s old (`.braid/fetch-cache.json`); `--fresh` fetches; a deleted tracking ref, an offline answer or a test's `gh` always fetches. Cached like GitHub's answer rather than skipped, so another machine's request shows within 30 s.
- A read-only run keeps what it learned about Git objects between runs, in `.braid/` of the main checkout (`src/braids/kept.ts`): whether one commit is in another (`ancestry-cache.json`), a commit's `braids/` listing (`tree-cache.json`), a blob's text (`blob-cache.json`) and an item's Done date (`done-cache.json`, `src/board/done.ts`). Each is a function of an object id, so none can be stale; only the read commands load or save them (`setReadRun`), a damaged file reads as empty, an ancestry no is kept only after a successful Git call that said so (exit 1, or a successful listing) in a repository that isn't shallow (a shallow clone says no for a commit its cut-off hides and yes after `--unshallow`), never a failed call; a Done date is not kept when it reaches the cut-off of a shallow clone; a save writes only into a `.braid` that already exists (a read command makes none: the package proof checks it).
- `list`, `view`, `requests`, `status`, `check` and `autonomy` read `braids/` ahead with parallel reads (`primeWorkingTree`, `src/braids/worktree.ts`; `fsTree` answers from it and reads the disk for anything it did not read ahead).
- `list` names the tips of `braid-requests` and `braid-inbox` with one `for-each-ref` (`prefetchTips`).
- `test/process-budget.test.ts`: `list` 7 to 6, the others unchanged on a cold run (each count now starts by deleting the kept files), plus warm tests. New `test/read-caches.test.ts` (10 tests, among them the ancestry keep rule against a real shallow clone before and after `--unshallow` and a failed call). Docs: `docs/cli.md`, `docs/decisions.md` (D0152.2), `docs/development.md`, the help text of `status` and `requests`.

## Every read command against 1 s (after medians)

B is 6c01bf9d (the PR head differs from it only by docs, logs and results). Large fixture: 450 braids, seed 1, no T3, no GitHub remote ([run/fixture-1.log](run/fixture-1.log)). This repository: warm (GitHub, T3 and the new files primed by an untimed run before each timed one), T3 reachable ([run/repo-warm.txt](run/repo-warm.txt)). A/A spread in brackets for the A column pair.

| Command | Fixture before / after | This repository before / after | Over 1 s after: cause |
| --- | --- | --- | --- |
| `--version`, `help`, `limits` | 0.09 / 0.08, 0.09 / 0.09, 0.11 / 0.13 s | 0.08 / 0.08, 0.08 / 0.08, 0.10 / 0.09 s | under 1 s |
| `decisions` | 0.85 / 0.64 s | 0.48 / 0.37 s | under 1 s |
| `check` | 0.56 / 0.31 s (A/A 5%) | 1.21 / 0.37 s (2%) | under 1 s; its 10 git starts (0.66 to 1.07 s of 0.98 to 1.42 s, measured) are 4 now |
| `view 0150` | 1.33 / 0.68 s (1%) | 0.60 / 0.36 s (1%) | under 1 s |
| `autonomy 0150` | 1.06 / 0.70 s (12%) | 0.68 / 0.50 s (4%) | under 1 s |
| `list` | 1.23 / 0.82 s (5%) | 0.84 / 0.51 s (12%) | under 1 s |
| `inbox --no-fetch` | 0.72 / 0.50 s (30%) | 0.39 / 0.39 s (2%) | under 1 s |
| `requests` | 1.87 / **1.28 s** (1%) | 2.64 / 0.51 s (16%) | fixture: measured, a cold run is 6 to 8 starts of 50 to 280 ms and one failing `gh` start of 0.15 to 0.28 s that only a repository with no GitHub remote has (run/profile-after.txt); that the rest of the 1.28 s median (0.86 s in the one quiet traced run) is machine load (CPU 5 to 46% per round) is inferred |
| `status 0150` | 2.41 / **1.23 s** (3%) | 4.33 / **1.27 s** (6%) | fixture: as `requests` (inferred share of load; 5 to 7 starts and the failing `gh`, measured). Here: a chain of async git starts (rev-parse, `log -M` 0.2 s, `cat-file`) for the Done dates, measured with the spy; the Done dates of this shallow clone are not kept (measured: `done-cache.json` holds the answers that don't reach the cut-off, `log -M` still runs every time), why they reach it is inferred. The range is 0.94 to 3.72 s: the median against 1 s is not decided |
| `facts 546` | 0.22 / 0.23 s | 1.30 / **1.36 s** (0%) | measured: one `gh pr view` (0.8 s) and one `git fetch` (0.67 s) over the network (run/profile-facts.txt); it decides, so it is never cached (0152/E). It exits 1 here on both builds (PR 546's branch is gone) |

With `--fresh` on this repository the commands that read GitHub stay over 1 s by design (run/repo-fresh.txt): `view` 2.97 / 2.82 s, `list` 3.78 / 3.30 s, `requests` 5.66 / 4.89 s, `status` 7.83 / 7.06 s (`gh pr list` alone is 2.3 to 3.3 s; `status --fresh` also asks T3). Before the cache expires nothing is faster than before; after it, one run pays (a single traced `status` with an expired T3 cache took 3.7 s on a loud machine).

**The brief's first Completion box is left unticked.** Over 1 s by median: `status` (fixture 1.23 s, this repository 1.27 s, range 0.94 to 3.72 s), `requests` on the fixture (1.28 s) and `facts` here (1.36 s, measured network). Measured causes: `facts`; the failing `gh` start and the process starts of the fixture's `requests` and `status` (spy); `status` here: the async `log -M` chain (spy). Not measured: how much of the fixture medians is machine load (inferred only: the one quiet traced `requests` run took 0.86 s against a 1.28 s median) and why this clone's Done dates reach the shallow cut-off. I did not move the box; the coordinator decides.

The box is closed on these numbers by the user's decision of 2026-12-12 (bumpy-blanket-8uie): `facts` and `status` are exempt from the goal, `requests` on the fixture (1.28 s) goes to 0152/G.

## Before and after

A and A2 are the base build (36431675, 0152/I accepted) twice (the A/A run), B is 6c01bf9d; each `tsc -p tsconfig.build.json`; 7 counted runs per variant after one warm-up round, interleaved in a seeded random order; threshold 10%, same-bound 5%. Verdicts for B against A (raw runs, order and CPU: `run/*.json`):

- Fixture: faster: `check` 0.56x, `requests` 0.69x, `status` 0.51x, `list` 0.66x; can't decide (ranges touch, one slow B run each): `view` 0.51x, `autonomy` 0.66x, `decisions`, `inbox`; same: `facts`, `help`.
- This repository, warm: faster: `check` 0.30x, `view` 0.59x, `status` 0.29x; can't decide: `autonomy` 0.73x, `requests` 0.19x (A/A 16%, one B run 2.38 s), `list` 0.60x (A/A 12%), `decisions`; same: `inbox`, `facts`, `limits`.
- `--fresh`: `requests` faster 0.86x; `view`, `list`, `status` can't decide (0.87 to 0.94x).

Process counts (cold, the budget test): `list` 7 to 6, the others as before; warm (the second run within 30 s): `requests` 2 fewer (no `ls-remote`, `fetch`), `autonomy`, `view` and `status` 2 to 6 fewer (`--merged`, `diff-tree`, `ls-tree`, `cat-file`, `log -M`), `status 0152` starts 0 `t3` processes against 7 (`--fresh`: 7; [run/t3-starts.txt](run/t3-starts.txt)).

## Readiness (expected next to live)

| Fact | Expected | A and A2 (base) | B (new) |
| --- | --- | --- | --- |
| commit and build | one base commit, same compiler | `36431675`, its own worktree, `tsc -p tsconfig.build.json`, node_modules linked | `6c01bf9d`, this checkout, the same compiler |
| data | the same for all | fixture seed 1 scale 1 (450 braids), made once; this worktree's tree | the same |
| cache state | the same treatment | A reads and writes only the GitHub cache; fixture has no GitHub remote; repository warm = an untimed run of the same command before each timed one, fresh = `--fresh` | the same priming, so B's new files in `.braid/` are warm as GitHub's is; B and A never read each other's files (A ignores the new ones) |
| machine | CPU under 25% | fixture start 17%, rounds 5 to 46%; repository warm 3 to 34% (median 16%), fresh 5 to 46% (median 20%); other agents running (2 codex, 7 node, 6 claude): not quiet | the same rounds (interleaved) |
| disk, power | enough; mains | 284 GB free at the start; power and thermal state not recorded (desktop) | same |
| runtime | the same | node 26.13.0, git 2.55.0.windows.3, gh 2.103.x; fixture run with an isolated HOME (no T3) | same |

## Validation

- Output unchanged on both repositories, old against new ([run/output-check-fixture.txt](run/output-check-fixture.txt), [run/output-check-repo.txt](run/output-check-repo.txt)): 20 identical, 3 different, 0 can't decide each. The 3 are `help`, `--help` and no arguments, whose `status` and `requests` lines name the new freshness (as 0152/E's did for `--fresh`); every read command is identical. The check detects a difference (these three) and 0152/A showed it failing on a planted one.
- Each cache and reader against the real thing: `test/read-caches.test.ts` (T3 cache: age, per-thread keys, `--fresh`, failures and sends never kept, damaged file; fetch cache against real repositories with a bare origin: counted `ls-remote`/`fetch`, a deleted tracking ref, an absent branch, offline never remembered; `fsTree` after the read-ahead against the disk on odd names, CRLF, a folder named `brief.md`, a missing file, another root, a link; `prefetchTips` against two `tips` reads; the kept file's damage and a run that isn't read-only); `test/process-budget.test.ts` (warm second runs: no `ls-remote`/`fetch`, no `--merged`, fewer object reads, the same output, damaged kept files read as empty).
- Docs: updated `docs/cli.md`, `docs/decisions.md`, `docs/development.md` and the help text; unchanged: `README.md`, `docs/getting-started.md`, `docs/board.md` (the board is not read-only and keeps its own reads), `docs/autonomy.md`, `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md`.
- Gate: the picker's suggestion was every test (`src/cli.ts` is shared); I ran 78 files (0152/I's set, `read-caches`, `read-run-memo` and every test importing a changed module) and dropped the rest to CI.

## Open

- `status` on both repositories and `requests` on the fixture are over 1 s with the causes above; `facts` is the network.
- Cache growth on this repository: `blob-cache.json` 2.9 MB, `tree-cache.json` 2.0 MB (caps 6 MB and 4 MB, oldest first). A command that needs few of them still parses them when it reads the branches; no timing showed it costing more than the processes it saved.

## Verified

- Causes 0152/I left inferred: `check` (10 git starts 0.66 to 1.07 s of 0.98 to 1.42 s) and `requests` (`ls-remote` 0.47 to 0.63 s, `fetch` 0.60 to 1.05 s: [run/net.txt](run/net.txt), [run/spy-base-requests.jsonl](run/spy-base-requests.jsonl)); T3 calls ([run/t3-calls.txt](run/t3-calls.txt): list 1.1 s, show 0.7 to 1.0 s); log "Measured" and "Found" of 2026-12-12.
- Timings with A/A: [run/fixture-1.json](run/fixture-1.json), [run/repo-warm.json](run/repo-warm.json), [run/repo-fresh.json](run/repo-fresh.json) and their `.log`/`.txt`; before the Done-date cache: `run/*-before-done-cache.*`; scripts `run/measure-warm.mjs` (0152/I's), `run/spy.mjs`, `run/trace.mjs`, `run/net.mjs`, `run/t3time.mjs`.
- `t3` starts of `status 0152`: 7 before, 0 warm, 7 with `--fresh` ([run/t3-starts.txt](run/t3-starts.txt)).
- Profile after: [run/profile-after.txt](run/profile-after.txt).
- Gate (fix round 1): 78 files, 779 tests, 778 pass on the full set and the one failure (`reviews.test.ts`, a Windows `EPERM` rename of a temp file) passes alone, 27 of 27; docs-gate passed. First round: [run/gate-summary.txt](run/gate-summary.txt), 776 pass.
- Process budgets (cold, exact): `node --test test/process-budget.test.ts`: 17 pass; it failed with "started only 6 git processes, the budget is 7" before `list` was lowered.

## Assumed or not checked

- inferred: the part of the fixture `status` and `requests` medians that the one quiet traced run does not show (0.86 s for `requests`) is machine load; the machine was not quiet (CPU up to 46% per round).
- inferred: why the Done dates of this shallow clone reach the cut-off (their chains end at the root commit it keeps); not checked item by item.
- assumed: a kept answer is never wrong unless a repository rewrites objects in place (`git replace`, grafts); the files are trusted like `.git`, so a planted wrong blob text would be served.
- not checked: Linux (CI runs the new tests there); SHA-256 repositories (the id patterns accept 40 or 64 hex digits); a `status` cache shared by two worktrees writing at once (each writes a temp file and renames; the worst case is one lost entry).
- not measured: the first run after a cache expires on the large fixture (it has no T3); the kept files' load time on its own.

## Impact

- components: `braid status`, `requests` (caches, `--fresh`), `list`, `view`, `check`, `autonomy` (read-ahead, kept object facts); `braid decisions`, `facts` and `inbox` read the kept object files through the branch readers; the board, every writing command and `clean` never load or save them. Output of every read command is unchanged (the output check); the help text of `status` and `requests` changes.
- data: new local files in `.braid/` of the main checkout (`t3-cache.json`, `fetch-cache.json`, `ancestry-cache.json`, `tree-cache.json`, `blob-cache.json`, `done-cache.json`), never committed; deleting any costs one read. `status` shows T3 thread data up to 30 s old.
- docs: see Validation.
- upgrade: none; older `.braid/` state is unaffected.

For later items:
- `fetchBranchG` runs `ls-remote` and then `fetch` (two network round trips, 1.1 to 1.7 s here); one `fetch` that tells "absent" by its exit code would halve it for every command that fetches, including the writing ones (0152/F). (0152/J)
- A Done date that reaches a shallow clone's cut-off is recomputed every run (`log -M`, 0.2 s of `status` here); keying the kept answer by the `shallow` file's content would keep it. (0152/J)
- The remaining time of `status` on a repository with a GitHub remote is the async chain of git starts for the Done dates and the T3 cache expiring every 30 s; the board as a warm cache (0152/G) is what removes both. (0152/J)

Needs the user: none.
