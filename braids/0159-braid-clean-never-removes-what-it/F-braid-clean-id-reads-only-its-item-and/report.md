# 0159/F: braid clean <id> reads only its item, and says what it reads

## What changed

- `braid clean <number>` has its own read, `readItem` (`src/commands/coordinate.ts`, next to the untouched `read()`): the braid's own files and branches, GitHub's pull request list without the check rollup (one `gh pr list`, `readPrStates`), T3's thread list, and a `thread show` for the running threads, for that braid's own recorded threads and for other braids' records that name no folder (an old record's folder is only known from T3; asking keeps a checkout such a running thread works in, as the whole run does; records with a folder are held by `othersOf` from the local records). It commits no alarms (writes nothing), and opens, updates and withdraws no cleanup request (the whole-project run still does). The two-pass dry run reuses that read in its second pass; E's code failed for any `braid clean <id>` ("no braid …" after the whole first pass), now fixed and tested.
- A dry run asks T3 each question once: `thread list`/`thread show` answers are kept for the run, errors too (a third of a big project's records name threads T3 doesn't know; the 30 s cache never keeps an error), the item loops use the read's short cache instead of asking each recorded thread again one after the other, the records and their parents are asked together (6 at a time) before the loops, and `parentsCheckout` shows each parent once. That last one is the "12 to 20 s of per-worktree work that isn't a check" E could not place.
- Progress: a line for each part of the read (`listing the worktrees`, `reading T3's threads …`, `reading braid …`, `reading GitHub's pull requests`, `asking T3 about N recorded threads`, `asking git which remote branches hold N checkouts`), and a heartbeat from a worker thread (`src/braids/heartbeat.ts`) that writes `still reading, N s` whenever 4 s pass without a line, so synchronous git calls on the main thread can't silence it. `braid accept --merge` prints `waiting for GitHub to work out whether PR #n is mergeable (read k of 8)` before each 3 s wait.
- The first pass's synchronous `for-each-ref --contains` calls for unrecorded T3 checkouts (0.15 s each, dozens) run 6 at a time without blocking, and their answers are kept for the second pass.

## Why

The PM saw `braid clean 0086 --yes` print "T3 could not be read (T3 didn't answer within 60 s)" and keep review checkouts. Cause (log, 2026-12-13, before the fix): `clean <id>` called the project-wide read, which does one `thread show` for each of 79 recorded threads (1.2 s each, 6 at a time: 16 to 20 s on a quiet T3 in everix, and over the 60 s limit when T3 answers three times slower), and the item loops asked them again one by one. Leftovers 2026-12-12-ushq (part 2), -ivmg, 2026-12-13-wxjr.

## Result: faster and quiet, but not the 10 to 20 s or "a few seconds"

Everix project, dry runs only, `run/` has every run. Same HEAD and `git status` before and after.

`braid clean 0074` (9 worktrees), 5 interleaved rounds:

| Variant | Runs | Median | Range | Longest stretch without a line (median, range) |
| --- | --- | --- | --- | --- |
| A (main, 55228284) | 5 | 57.1 s | 45.8 to 66.4 | 21.3 s (12.3 to 25.9) |
| A' (main again) | 5 | 58.4 s | 52.3 to 80.9 | 24.2 s (19.5 to 29.3) |
| B (this branch) | 5 | 26.6 s | 20.8 to 30.0 | 4.7 s (4.68 to 4.72) |

`Verdict: B faster than A by 53% (median ratio 0.47 against A, 0.46 against A'; ranges don't overlap; A/A spread 2.3%; threshold: "a few seconds", not met). Measured: wall time, output equality (one hash over all 15 runs), no T3 timeout in 5 runs in a row. Inferred: where the remaining 26 s go (about 8 s read, the rest the checks of 9 worktrees). Can't decide: none.`

Whole-project dry run, 3 interleaved rounds (a round takes about 10 minutes now; stopped after round 3):

| Variant | Runs | Median | Range | Longest stretch without a line |
| --- | --- | --- | --- | --- |
| A (main) | 3 | 298.9 s | 221.2 to 334.8 | 23.4 s (22.4 to 35.5) |
| A' (main again) | 3 | 226.0 s | 216.2 to 260.0 | 29.5 s (22.5 to 29.9) |
| B (this branch) | 3 | 114.5 s | 110.6 to 143.8 | 5.0 s (4.88 to 5.01) |

`Verdict: B faster than A and A' (median ratio 0.38 and 0.51; B's slowest run is faster than A''s fastest; the A/A spread is 32% from load 9 to 96% by other agents, so the size of the gain is uncertain, the direction is not; 3 runs per variant: indicative, ranges separate). Target 10 to 20 s: not met. Longest stretch without a line: met (5.0 s). Measured: wall time, longest gap. Can't decide: the size of the gain.`

Against the build before this strand (`080f6637`, run before and after B): 152.5 s and 154.0 s against B's 121.1 s (ratio 0.79), and the stdout of all three is identical.

### What is left, and whose it is

In a B whole run (`run/progress-whole-B.err`): the read ends at 23.5 s (T3's 79 `thread show` calls, about 20 s even 16 at a time: **0088/B**), 17 s go to the first pass's synchronous `for-each-ref --merged` (one listing per base commit, 12 of them, 0.6 to 2.2 s: **a later item**, parallel prefetch or `merge-base --is-ancestor`), then the 58 never-lose-work checks of the pool finish at 118 s (**0159/E's pool or later**; fewer checks, or checks skipped for a worktree unchanged since a past clean). `clean <id>` has no such floor for T3 now (about 8 s of read), its 26 s are the 9 checks.

## Validation

See Verified. Readiness (both sides identical): project everix at `2f9677f8`, 109 worktrees listed, T3 running; builds from `tsc -p tsconfig.build.json` (A: `55228284`, B: `35a3a49c` plus docs); `.braid/` ancestry, blob and tree caches warm, github and t3 caches (30 s) expired between runs; fresh process per run; seeded random order per round (`run/matrix.mjs`); load before each run in `run/runs-*.jsonl` (9 to 96% from other agents); 317 GB free; Node 26.13.0.

## Docs

Updated: `docs/cli.md` (the `braid clean` and `braid accept` rows), `docs/decisions.md` (D0159.3). Unchanged: `README.md`, `docs/getting-started.md`, `docs/board.md`, `docs/autonomy.md`, the help text (no flag changed), `docs/development.md`, `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md`.

## Open

- Review bots: none yet.
- Test pick: `npm run verify -- -List` said every test (a shared file, `src/cli.ts`, changed). I ran 26 test files instead: every `clean-*` test and `start-clean`, `done*`, `merge-gate`, `evidence` (accept), `coordinate`, `t3`, `cli`, `github-cache`, `unreadable-other-items`, `writing-reads`, `branch-only`, `reviews`, `launch`, `readiness`, plus the new `test/clean-item.test.ts`. Dropped: the other 120 (nothing else reads `readItem`, the memo, the heartbeat or `viewSettled`'s new argument); CI runs the full suite.
- The first gate run flagged a temp folder my heartbeat test left (`braid-beat-…`); the test now removes it, and `npm run verify -- -Tests test/clean-item.test.ts` passes with the leak check.
- Review fix round (PR comment 7668997953): the gap where an old other-braid record (no folder) runs in this braid's checkout is closed (`readItem` asks those records; test in `test/clean-item.test.ts` fails without it). `run/summary.mjs` now prints `distinctOutputs` (1 for the 15 item runs) instead of `allSameOutput`, whose `false` for B came from round 1 running B before any A. Preview on a failed `thread show`: unchanged from before this strand: a dry run says `would drop the record … T3 doesn't know the thread` on any failed answer; the run's memo only repeats that answer within one run (the 30 s cache never stores errors), and `--yes` asks fresh as before. Left as is: separating "unknown" from "T3 failed" is a change to what clean says, not to its speed.
- The matrix stopped at 3 whole-run rounds, not 5: more would not narrow the A/A spread on a loaded machine.

For later items:
- Prefetch or replace the first pass's `for-each-ref --merged` listings (about 13 s of synchronous time in a whole run).
- Leftover 2026-12-13-uja7 (pool error, dead worker and `NO_BRANCH_NO_REMOTE` re-ask tests, a pool timeout) is still open; this strand did not touch the pool.
- Fewer checks: skip a worktree whose HEAD, index and submodule states are unchanged since a past clean said it was clean.

Needs the user: none

## Impact

- components: `braid clean` (`src/commands/clean.ts`: item read path, the memos, the prefetches, the heartbeat), the item read `readItem` (new, `src/commands/coordinate.ts`), `parentsCheckout` (`src/board/t3.ts`, one optional argument, default unchanged), `braid accept` (`src/commands/done.ts`: an optional progress callback), the new `src/braids/heartbeat.ts` and its worker.
- data: none written; a dry run writes the same git-ignored `.braid/` caches as before (`t3-cache.json`, `github-cache.json`, ancestry, blob, tree) and fetches `braid-requests`; `notified.json` is no longer written by `braid clean <id>` (it commits no alarms).
- install: the build adds `dist/braids/heartbeat-worker.js`, loaded as a worker file by URL.
- upgrade: no state or format changed.
- docs: `docs/cli.md`, `docs/decisions.md` (D0159.3).
- client communication: none.

Search for other users of what changed: `rg "read\(root" src` (`read()` is untouched; `readItem` is called only from `clean.ts`); `rg "parentsCheckout"` (clean.ts and board code: one new optional parameter); `rg "viewSettled"` (done.ts, two calls, both pass `opts.progress`); `rg "cleanCommand"` (cli.ts, tests: `beatThread` and `progress` are optional).

## Verified

- Cause of the T3 timeout: the log, 2026-12-13 (`run/t3time.mjs`: 79 `thread show` calls, 15.9 to 20.4 s on a quiet T3; 16 at a time no faster).
- `clean <id>` decides what the whole run decides: `test/clean-item.test.ts` (lines of the item run equal the whole run's for that item, apart from the cleanup request's "(would ask you)"; the comparison fails when a worktree is made dirty); everix: one stdout hash over all 15 `clean 0074` runs of A, A' and B (`run/runs-item.jsonl`), and B's whole-run stdout equals the pre-F build's, twice (log, 2026-12-13).
- `clean <id>` asks T3 about its own threads only, each once (`test/clean-item.test.ts`: only `rev1`, `rev2`, `coord`; the whole run asks about the other braid's thread, so the check can fail); an unreadable T3 keeps the checkouts (same file); no T3 timeout in 5 B runs in a row in everix (`run/runs-item.jsonl`, no "T3 could not be read" in the outputs).
- Progress: `test/clean-item.test.ts` (a 5.6 s T3 answer gives stage lines and `still reading`; a blocked main thread gets one heartbeat line from the worker; accept's mergeability wait says so before each wait); everix longest stretch 4.7 s item and 5.0 s whole (`run/progress-*.err`).
- Timings and equality: `run/runs-item.jsonl`, `run/runs-whole.jsonl`, `run/summary-*.txt`, scripts `run/matrix.mjs`, `run/timed.mjs`, `run/summary.mjs`.
- Gate: `npm run verify -- -Tests <26 files>`: `ℹ tests 266`, `ℹ pass 266`, `ℹ fail 0`, 12 min 14 s, `docs-gate` passed, leak check clean (after the fix round; the first round flagged a temp folder of my heartbeat test, since fixed).
- Everix untouched: `git status --porcelain` identical before and after (`run/everix-status-before.txt`, `-after.txt`), HEAD `2f9677f8` both times; no `--yes`; only braid's git-ignored `.braid/` caches and the `braid-requests` fetch (sizes in `run/everix-braid-after.txt`).

## Assumed or not checked

- assumed: the T3 timeout happens when T3 answers about three times slower than in my runs (loaded T3); I could not make T3 slow on demand, so the measured part is the call count and the per-call time, not a reproduced 60 s.
- inferred: where the 26 s of `clean 0074` go (about 8 s read from progress timestamps, the rest the checks); no profile of the checks.
- not checked: Linux timings (the new code is cross-platform and CI runs the new tests); a cold disk cache; a run with `--yes` in everix (never run there).
- not proven: that `notified.json` changed in E's runs because of clean's `sig.commit(alarms)`; the item path no longer calls it.
