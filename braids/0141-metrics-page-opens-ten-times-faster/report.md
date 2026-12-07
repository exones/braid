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

Isolated board on a copy of the real trace database, headless Chromium, run order random and interleaved, A = `main` at b59feb19, A2 = the same build again (A/A), B = this branch, wait-warm 61 s, a short wait for the machine to go below 40% CPU before each run (the machine never stayed below 20%: other agents run on it; load before each run is recorded in the results, 14-98%).

Final matrix, B = the shipped head 1d2946c0 (`run/final-gated.jsonl`, 10 runs per side per case, interleaved in random order, seed 2030; load before runs 12-97% CPU, recorded per run). Medians in ms (ranges in brackets):

| Case | A (main) | A2 (main again) | B | ratio A / A2 / pooled | Verdict |
| --- | --- | --- | --- | --- | --- |
| cold open | 6680 (5724-9044) | 8328 (6022-11964) | 508 (268-1032) | 13.2x / 16.4x / 14.8x | 10x met |
| warm open | 2360 (1827-5915) | 2941 (1975-14253) | 109 (89-177) | 21.6x / 26.9x / 24.8x | 10x met |
| switch days | 13693 (7548-20771) | 14088 (8806-21301) | 725 (573-1161) | 18.9x / 19.4x / 19.2x | 10x met |
| switch programme | 14651 (8523-18155) | 14303 (10711-20253) | 380 (309-743) | 38.6x / 37.7x / 38.6x | 10x met |

B's ranges never overlap the base's; the worst case (smallest base run over largest B run) is 5.5x cold, 10.3x warm, 6.5x switch days, 11.5x switch programme. The A/A spread of the medians is 2-25%.

What cold and warm mean here (the PM's answer thirsty-potato-7ij6, log `Decided` 2026-12-06): warm is the page reopened later, as the board serves it, so the answer the board keeps ready counts. Cold is the first open after the board starts. How cold is measured without the kept answer: in this build the board keeps the default answer ready only after a page request (the warm tick checks `usedAt`, set by every `kept` call), so the cold request is by construction the one that computes it; the timer fills nothing before it. The first tick after the start still reads the calibration and the default range once, as before, and that is part of the cold figure. The test "the warming stops when nobody has used the page for 5 minutes" pins that an unused board keeps nothing ready.

An earlier try with no start-time reads at all (`run/final-gated-1-cold-8x.jsonl`, head 1f2d07b6) gave cold 8.6x pooled (1320 vs 9662 / 11977 ms, load up to 100%), so the first tick was kept.

Earlier matrices, kept in `run/`, and why the warm open moved:
- `run/final.jsonl` (head 9c60b12d, 5 runs): warm open 3996 / 3214 vs 378 ms, 9.6x pooled, can't decide.
- `run/warm10.jsonl` (the same code, 10 runs, machine at 14-98%): warm open 3158 / 3106 vs 506 ms, 6.2x. The server time of the warm request was 200-520 ms although the view itself takes 40-70 ms in process: the request waited behind stalls of the board's own event loop (its feed refresh starts `git`, `gh` and `t3` processes; `run/lagprobe.mjs` showed stalls of 0.2-1.6 s). A request that finds a kept answer took 7 ms.
- Fix: `warmMetrics` keeps the answer to the page's first request (`/api/metrics?days=7`) ready while the page is in use, refreshed after 10 s of its 20 s life, so a reopen finds it (measured above: 109 ms).
- `run/warm10-final.jsonl` (head 8fc3bbdd, the timer filled the answer even when the board was unused): warm open 20x; kept for the record.
- `run/warm10-aborted-quiet-gate.jsonl`: an abandoned attempt that waited up to 10 minutes per run for a quiet machine; the machine did not get quiet, so it was dropped.

## Docs checked

- `docs/board.md`: updated (Metrics paragraph).
- `README.md`, `docs/development.md`, `docs/decisions.md`: unchanged, not affected.

## Impact

- components (the board): the Metrics page answers faster and can show a pending tile for the strand costs until the first item-facts read (a worker thread, at most every 5 minutes) has finished; a 5 s timer in the board (skipped under the test runner) keeps the page's reads and its first answer ready, only while a page request came in the last 5 minutes (one read at the board's start; nothing otherwise). `braid stats` and the other CLI commands read the same functions as before, without the process-level keeping.
- components (shared code): `gitAsync` (`src/braids/gitio.ts`) now runs at most 4 `git` processes at once. Its users, found with `rg "gitAsync\("` in `src`: `src/inbox/branch.ts`, `src/braids/branches.ts`, `src/board/done.ts`, `src/commands/board.ts`, `src/braids/gitbranch.ts`, `src/braids/repo.ts`, `src/board/valve.ts`, `src/board/plans.ts`, `src/board/wake.ts`, `src/board/signals.ts`. For them a call can wait in a queue behind up to 4 others; results and errors are unchanged (the queue wraps the same `execFile`). Pinned by the git-limit test in `test/metrics-speed.test.ts` and the board and git tests of the gate.
- components (shared code): `pushTo` (`src/trace/group.ts`, new) replaces `[...old, x]` in `calibrate.ts`, `compare.ts`, `metrics-items.ts`, `metrics.ts` and `metrics-page.ts` (`rg "pushTo\("`); same groups in the same order, pinned by the pushTo test and the unchanged figures (26 answers, 0 differences).
- components (shared code): `readEffective` and its price lookup (`priceIndex`, `priceFor` kept as the reference): users found with `rg "readEffective\("` are `compare.ts`, `metrics-events.ts`, `metrics-items.ts`, `metrics.ts`, `stats.ts`, `metrics-page.ts`, `board/metrics.ts`, and `rg "priceFor\(|priceIndex\("` gives `metrics-events.ts`, `stats.ts`, `metrics-page.ts`; they get the same effective usage, pinned by the priceIndex and readEffective tests. `Query.braids` is a new optional filter nothing else sets. `calibrateAll` (users: `compare.ts`, `commands/stats.ts`, `board/metrics*.ts`) now reads its calls with the light `readUsage`, pinned by the readUsage-versus-readEffective test; the board alone uses `calibrateAllKept`.
- data: none. No trace schema change (`git diff main -- src/trace/db.ts` is empty), no new state file; the caches live in the board process.
- docs: `docs/board.md` (Metrics paragraph) updated for the item-facts worker, the pending tile, the answer cache and the kept reads; the other docs from `BRAID.md` are unchanged.
- upgrade, install, client communication: none.

## Verified

- Before and after medians, ranges, A/A: `run/warm10-final.jsonl` with `run/ratios.mjs` (the final matrix above), the earlier ones listed under Validation, the log `Measured` entries of 2026-12-06.
- Numbers unchanged at the shipped head 1d2946c0: 26 endpoint answers, 0 differences; a known bad case (a call dropped from the copy) shows 94 differences; the tiles-versus-stats check ok for both programmes (`run/equal-final.txt`; on `sfil-v5` the `chart days` line fails on `main` too, because `braid stats --by day` lists only the 5 days that have calls, the four value checks are ok). Scripts `run/equal.mjs`, `run/tiles-vs-stats.mjs`.
- A test per rewritten function: `test/metrics-speed.test.ts` (11 tests), mutation-checked.
- No schema change: `git diff main -- src/trace/db.ts` is empty.
- Gate: `npm run verify -- -Tests` over the metrics-speed, metrics-page, stats, stats-compare, trace-*, board, board-start, board-async, board-cheaper-reads, board-tree, board-snapshot, board-limits, git-cached-per-root, requests-record and github tests: 190 tests, 190 pass, 0 fail (180 s, at the shipped head; `~/.braid/artifacts/braid/0141/gate3.log`). Added to the picker's suggestion: the board and git tests, which use the changed read paths. Log at `~/.braid/artifacts/braid/0141/gate.log`.

## Assumed or not checked

- assumed: the user's machine behaves like this one (a Windows box under 35-95% load); the real board also has its own feed refresh running.
- not checked: the machine was never quiet (other agents ran on it, 14-98% CPU before runs), so the absolute times are those of a loaded machine; the ratios were measured against `main` in the same interleaved matrix.

- cost of the warm timer: while the page is in use (a request in the last 5 minutes) the board spends about 40-70 ms of its event loop every 10 s refreshing the default answer, plus about 0.3 s when the trace database changed (a collect); not measured on the board's other work, inferred from the in-process timing (`run/repeat.mjs`).

## For later items

- The timer's work follows the page's use with a 5 minute memory; a longer or per-viewer rule, or moving the metrics reads to their own thread so the board's feed-refresh stalls cannot delay them, is for a later item.
- Fewer or off-thread spawns in the board's feed refresh: its synchronous `git`/`gh` starts stall the event loop for seconds on Windows, which is now the main remaining cost on the first open after a restart and inflates the control view (3-4 s, not in the open path).

## Needs the user

none
