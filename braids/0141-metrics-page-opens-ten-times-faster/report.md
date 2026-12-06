# 0141 report: Metrics page opens ten times faster

## What changed and why

The Metrics page was slow because of compute over the call rows, not SQL (measured, log `Found` 2026-12-06). Fixes in order of measured share:

- Linear grouping (`src/trace/group.ts`, `pushTo`) in place of quadratic `[...old, x]` (the `all` programmes, 14 days case took 95 s in process).
- A per-model, per-day price index (`priceIndex` in `src/trace/stats.ts`) in place of filtering and sorting the price rows per call.
- A light call read (`readUsage`) for the limit calibration, and the calibration and the range reads kept in the process while the trace database fingerprint (`src/trace/fingerprint.ts`) is unchanged.
- The strand cost reads only the braids of the merged strands, not the whole history.
- The item facts (`gh pr list`, git) are read in a worker thread from the board's start, kept 5 minutes, served stale; the page shows a pending tile and asks again (`src/board/item-facts.ts`, `web/src/Metrics.tsx`).
- At most 4 `git` starts at once in the board's reads (`src/braids/gitio.ts`), and a 5 s warm timer that redoes the default view's reads after a collect writes (`warmMetrics`).

No trace schema change, no collect redesign.

## Validation

Isolated board on a copy of the real trace database, headless Chromium, run order random and interleaved, A = `main` at b59feb19, A2 = the same build again (A/A), B = this branch at c4304d08, 5 runs each, wait-warm 61 s. Medians in ms:

| Case | A | A2 | B | ratio (A / A2 / pooled) | Verdict |
| --- | --- | --- | --- | --- | --- |
| cold open | 9895 (6204-10629) | 8456 (6607-10539) | 722 (470-1360) | 13.7x / 11.7x / 13.0x | 10x met |
| warm open | 3996 (3242-6201) | 3214 (2602-4970) | 378 (322-724) | 10.6x / 8.5x / 9.6x | can't decide (just under 10x pooled) |
| switch days | 27810 (18923-32360) | 19207 (12633-30902) | 706 (627-1623) | 39x / 27x / 31x | 10x met |
| switch programme | 24094 (20239-37704) | 18377 (16727-35857) | 503 (303-650) | 48x / 37x / 40x | 10x met |

B's ranges never overlap the base's. The A/A spread is 17-45% (machine load 35-95% before runs), so the noise is large. Warm open stays near the 10x line: it is bimodal on the base (and on B when the 5 s warm tick has not yet redone the caches after a collect write).

## Docs checked

- `docs/board.md`: updated (Metrics paragraph).
- `README.md`, `docs/development.md`, `docs/decisions.md`: unchanged, not affected.

## Impact

- `calibrate.ts`, `stats.ts`, `metrics*.ts`, `compare.ts`: grouping uses `pushTo`, same results (tests compare old and new on fixtures); `braid stats` calls the same functions without the process-level keeping.
- `gitio.ts`: the git cap of 4 applies to every async git read of the board; others wait briefly in a queue.
- `item-facts.ts`: the Metrics view can report `itemsPending`; the page retries after 1.5 s; the answer cache does not keep pending answers.
- `board.ts`: a 5 s warm timer (skipped under the test runner).

## Verified

- Before and after medians, ranges, A/A: `run/final.jsonl`, `run/ratios.mjs`, log `Measured` 2026-12-06; earlier before and A/A runs in `run/before-AA.jsonl`, `run/final-2-matrix.jsonl`, `run/final-1-superseded.jsonl`.
- Numbers unchanged: 26 endpoint answers, 0 differences (`run/equal.mjs`, `run/answers-before.json`, `run/answers-after.json`); a known bad case (a call dropped from the copy) shows 94 differences; the tiles-versus-stats check (`run/tiles-vs-stats.mjs`) is ok for both builds. Run before the last two commits (warm timer, strand read), which change when reads are redone, not what they compute; re-covered by the fixture tests below.
- A test per rewritten function: `test/metrics-speed.test.ts` (11 tests), mutation-checked.
- No schema change: `git diff main -- src/trace/db.ts` is empty.
- Gate: `npm run verify -- -Tests` over the metrics-speed, metrics-page, stats, stats-compare, trace-*, board, board-start, board-async, board-cheaper-reads, board-tree, board-snapshot, board-limits, git-cached-per-root, requests-record and github tests: 188 tests, 188 pass, 0 fail (330 s). Added to the picker's suggestion: the board and git tests, which use the changed read paths. Log at `~/.braid/artifacts/braid/0141/gate.log`.

## Assumed or not checked

- assumed: the user's machine behaves like this one (a Windows box under 35-95% load); the real board also has its own feed refresh running.
- not checked: the equality diff was not rerun after the final two commits on the whole page, only by the tests.
- not met: warm open pooled 9.6x (10.6x vs A, 8.5x vs A2), so the "After" box is not ticked.

## For later items

- Fewer or off-thread spawns in the board's feed refresh: its synchronous `git`/`gh` starts stall the event loop for seconds on Windows, which is now the main remaining cost on the first open after a restart and inflates the control view (3-4 s, not in the open path).

## Needs the user

none
