# 0159/E: Parallel worktree checks

## What changed

- A `braid clean` dry run makes the never-lose-work checks of its worktrees in a pool of 6 worker threads (`src/braids/worktree-checks.ts`, `worktree-checks-worker.ts`). The workers run the same synchronous `worktreeKept`, so there is one copy of every check.
- The dry run reads and decides twice. Pass 1 learns which worktrees the run asks `worktreeKept` about and hands each to the pool at once, so the checks overlap with its reading. Pass 2 reuses pass 1's read, takes the answers from the pool and prints the same lines in the same order. `--yes` is unchanged and sequential.
- T3's `show` per recorded thread and `mergedTip` are remembered for the passes of one dry run. Stderr gets `checked <path>` lines as the pool answers and `still reading, N s` after 4 s without a line.
- Shared function: `worktreeKept` / `worktreeUnsafe` stay synchronous, and no caller of `braid start` or accept's cleanup moved. The `safe` heads can lift one reason only, so pass 2 asks again for that one (`NO_BRANCH_NO_REMOTE`, exported from `remove-worktree.ts`).

## Why

The checks were 65 to 90 s of a 120 s dry run in the everix project (105 worktrees, 21 checked), one after the other.

## Result: faster, the 10 to 20 s target is not met

Everix dry run, 5 interleaved runs per variant, wall time in seconds:

| Variant | Runs | Median | Range | Longest stretch without a stderr line (median, range) |
| --- | --- | --- | --- | --- |
| A (main, `e3af4ba6`) | 5 | 119.8 | 116.1 to 141.7 | 22.9 (21.4 to 26.8) |
| A' (same build again) | 5 | 124.6 | 122.3 to 136.6 | 25.5 (22.2 to 26.7) |
| B (`c278dd53`) | 5 | 85.1 | 82.0 to 95.2 | 12.9 (11.6 to 19.0) |

`Verdict: B faster than A by 29% (median ratio 0.71 against A, 0.68 against A'; ranges don't overlap; A/A spread 4%; threshold: the 10 to 20 s target, not met). Measured: wall time, output equality. Inferred: where the rest goes. Can't decide: none.`

Why it is not 10 to 20 s: the reading (about 22 s) plus the T3 and git calls of the first pass remain, about 55 s of the 85 s; they are the part 0088/B (fewer T3 calls) and 0159/F (item-only read) address, not the git checks. The first pass still blocks the main thread in synchronous git calls for up to about 13 s at a time, which a heartbeat can't interrupt. The "no silent stretch over about 5 s" half is also not met (12.9 s median); the base build has 22.9 s.

## Validation

See Verified. Readiness (both sides identical): project everix4 at `2f9677f8`, 105 worktrees, 21 checked, T3 running; build flags from the same `npm run build`; warm caches (earlier runs had filled `.braid/*-cache.json`); load before each run 6 to 85% (other agents running); 330 GB free; each variant in a fresh process, interleaved in a seeded order (`run/matrix.mjs`).

## Docs

Updated: `docs/cli.md` (the `braid clean` row), `docs/decisions.md` (D0159.2). Unchanged: `README.md` (it names no speed or order), `docs/getting-started.md`, `docs/board.md`, `docs/autonomy.md`, the help text (no flag changed), `docs/development.md`, `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md`.

## Open

- Review bots: none yet.
- Test pick: `npm run verify -- -List` suggested 28 of 146 test files (every importer of `clean.ts`); I ran that set unchanged and added `test/clean-pool.test.ts`, which the picker found too. Dropped: none.

## Everix state before and after (dry runs only, never `--yes`)

`git status --porcelain` identical before and after (`run/everix-status-before.txt`; same HEAD `2f9677f8`). No request or record was opened or changed (the output says only `would …`). The runs wrote braid's own git-ignored `.braid/` files: `ancestry-cache.json`, `blob-cache.json`, `github-cache.json`, `t3-cache.json`, `tree-cache.json` (sizes in `run/everix-braid-before.txt` and `-after.txt`) and fetched `braid-requests` (`refs/remotes/origin/braid-requests`). `notified.json` also changed size; it is not a clean cache, and a running board or another agent probably wrote it (not proven).

For later items:
- Make the first pass cheap or avoid it: a dry run's second pass costs about 20 s of per-worktree work that isn't a check (not found in a CPU profile; the main thread is idle for most of it, waiting on child processes).
- `braid clean` reading: 0088/B and 0159/F (as the brief says).

Needs the user: none

## Impact

- components: `braid clean` dry run (`src/commands/clean.ts`); the new pool modules; `remove-worktree.ts` exports one more constant.
- data: none; a dry run still writes only the same git-ignored `.braid/` caches (found by running it in everix).
- install: the build adds `dist/braids/worktree-checks-worker.js`, loaded as a worker file by URL.
- upgrade: no state or format changed.
- docs: `docs/cli.md`, `docs/decisions.md`.
- client communication: none.

## Verified

- Keep/remove decisions equal main's: the stdout of all 30 dry runs (15 of the first build, 15 of the final one) in everix is byte-identical to the first A run (`cmp`, no DIFF); the comparison fails on a planted difference in `test/clean-pool.test.ts` (a worktree made dirty after the plain run changes the pooled run's output).
- Same answers from the pool as `worktreeKept`: `test/clean-pool.test.ts`.
- Timings: `run/runs-final.jsonl` (raw per-run values, order, load, free disk), `run/runs-first-build.jsonl` (5 rounds of the build before the heartbeat line), summarised with `node run/summary.mjs <file>`; the log's `Measured:` of 2026-12-13.
- Gate: `npm run verify`, exit 0, `docs-gate: passed`, 28 of 146 test files selected, `ℹ tests 279`, `ℹ pass 279`, `ℹ fail 0`, 6 min 59 s. The start-clean "still in use" test (leftover 2026-11-28-fvfr) didn't fail.
- Everix untouched: see "Everix state" above.

## Assumed or not checked

- assumed: the 12 s to 20 s of the second pass that is not checks sits in per-worktree work waiting on child processes; the CPU profile shows the main thread idle, and I did not find the call.
- not checked: a dry run in a project with a cold disk cache; Linux timings (the pool's code is cross-platform and CI runs the new test).
- not proven: that `notified.json` was written by something other than clean.
