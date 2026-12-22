---
id: '0141'
title: "Metrics page opens ten times faster"
status: To Do
labels: ["kind:story", "tier:M", "experiment"]
dependencies: []
related: ['0132', '0140', '0086']
delivery: epic
autonomy: free
---
## Goal

Programme pm/autonomous-dev-machine (PM thread 9b3a8157-f696-45de-ac39-f35a4a90cf9b). The user, 2026-12-06: "opening Metrics and showing even last 7 days is very slow, make it at least x10 times faster". The board's Metrics page (braid 0132) opens and draws the 7-day Overview, and switches days and programme, at least 10 times faster than on `main` at b59feb19, on the user's real trace data, cold and warm, with the numbers unchanged.

The PM's first measurement on the user's machine (installed board at b59feb19, trace database about 47 MB, about 106k calls; one request each, the page makes several): `GET /api/metrics?days=7` 2.5 s; with `compare=1&fresh=1` 3.8 s; `/api/metrics/drill?days=7&fresh=1` 1.2 s; `/api/metrics/control` 0.3 s. The cause is not known: measure where the time goes first, then fix what the measurement shows.

Expected size: about 300 to 500 lines in 6 to 10 files, a measurement script and its run records included.

## Start here

- `src/board/metrics.ts`: the four endpoints, `kept` (the 20 s answer cache), `metricsView`; `src/commands/board.ts` around `/api/metrics` (the answer is computed synchronously on the board's event loop).
- `src/trace/stats.ts`: `readEffective` (every call of the range, joined to `threads`, each priced by `priceFor`, which filters and sorts the price rows per call), `sharingReads`, `dailyByRole`.
- `src/board/metrics-page.ts`: `tilesOf` (calls `calibrateAll`, then several metrics, each over the same calls; with `compare` a second range), `markersOf`, `braidRows`, `drillOf`, `itemFacts` (the checkout and GitHub, kept 5 minutes).
- `src/trace/calibrate.ts`: `calibrateAll` reads every call from a week before the earliest limit snapshot to the last one, i.e. far more than 7 days, on every request.
- `src/trace/metrics.ts`, `metrics-items.ts`, `metrics-events.ts`: `grouped` builds each group with `[...old, c]` (quadratic in a group's size); `calibrateAll` does the same per limits window.
- `web/src/Metrics.tsx`: `useLoad` per endpoint, the 30 s `tick`, which requests the page makes on open and on a filter change, and in what order.
- `src/trace/db.ts`: the schema and its indexes (`calls_at`, `calls_thread`, `calls_session`).
- 0132's report and docs/board.md (Metrics) for what the page shows; 0132/F's `run/tiles-vs-stats.txt` for how the page was checked equal to `braid stats`.
These are leads from reading, `inferred:` only; the measurement decides.

## Change

- **Measure first, then fix.** Phase 1, on `main` as it is: a repeatable measurement (a script under `scripts/` or the item's `run/` folder, your call) of (a) what the user sees: time from opening the Metrics page to the 7-day Overview drawn, and from a days or programme switch to the new Overview drawn, in a real browser against a board built from the branch; (b) each request's server time; (c) a split of one request into SQL, collect-on-read, pricing, metric computing, JSON building and serialisation, item facts, and the answer cache's effect. Write the split into the log as `Found:` with the numbers, then fix in order of measured share until the target holds.
- Likely fixes, only where the measurement shows them: read the range once and reuse it across tiles, rows and markers; price per model once per request instead of per call; linear grouping; calibration over the window it needs, or computed once per collect and kept in the process; the page asking for what it draws first (Overview) before the rest; work done off the request path. Pick the smallest change that reaches the target.
- **No trace schema change** unless the measurement shows an index or a summary table is the fix; then it is migration 2 (braid 0135 takes the next number), the item becomes tier L, and you stop and propose it to the coordinator first (it is a persistent data format).
- No new state kind where an existing one can carry it (the programme rule: "don't create spaghetti states"). An in-process cache is fine; a new file or table only through the stop above.
- Tests: the page's numbers stay equal to `braid stats` for the same filters (extend 0132/F's checks, `test/metrics-page.test.ts`, `test/stats.test.ts`); a test for each rewritten function (grouping, pricing, calibration) that compares old and new results on a fixture.
- Shared: `readEffective`, `priceFor`, the metric functions and `calibrateAll` are used by `braid stats`, `braid stats compare` and the Control view; their results must not change.
- **Live runs are isolated.** Copy the user's trace database (`~/.braid/trace.sqlite`, read-only, never written) and `~/.braid/trace.json` into a temp home; run the branch's board from a build with HOME, USERPROFILE, CLAUDE_CONFIG_DIR, CODEX_HOME, T3CODE_HOME, BRAID_T3_DB and BRAID_WORKTREES_DIR at that temp folder, on its own port, and `braid t3 set --access cli` there first. Never touch the real `~/.braid` or the installed board on port 7800, except to read timings. Stop only processes you started, by PID; never by image name (`taskkill /IM node.exe` and the like). Your worktree, never the main checkout.

## Already decided

- The target is what the user sees: open to the 7-day Overview drawn, and a days or programme switch, at least 10x faster than at b59feb19, both cold (first open after the board starts: no answer cache, no item-facts cache) and warm (reopened later, as the board serves it). Before and after are stated with the method, on the user's real data (a copy of their trace database).
- Numbers on the page stay equal to `braid stats` for the same filters, as 0132's live check proved.
- No trace schema change unless the measurement shows it is the fix (then migration 2, through a stop); braid 0135 takes the next migration.
- Measure on `main` now; start no code change in the metrics files until 0140's PR #509 has merged into `main` (the coordinator tells you), then merge `main` into this branch first.
- Related to 0132 (Metrics: what the work costs and how it flows, Done): its code is what this speeds up; its numbers are the reference.
- Related to 0140 (Metrics: whole days, the named until day, Control on a phone, PR #509): it changes the same files (`src/commands/stats.ts`, `stats-compare.ts`, `src/trace/calibrate.ts`, `src/board/metrics.ts`, `web/src/Metrics.tsx`, `MetricsControl.tsx`); it merges first, and this branch merges `main` before any code change in them.
- Related to 0086 (Board lanes collapse, Held lane, Hold all, final PR soon): it touches the board's UI and `docs/board.md`; whichever merges second merges `main` first. Before the PR, run `braid list --open` and merge `main` if 0086 or 0140 merged since.

## Out of scope

- New metrics, new views or a changed look of the page; the Thread trace and Control views beyond not getting slower.
- `braid stats` output formats (`--json` shapes stay).
- The board's 5-minute collect itself, except where the measurement shows it blocks the page.

## Completion

- [x] Before: the time to the 7-day Overview drawn (open, and a days or programme switch) and each request's server time on `main` (b59feb19, or `main` after #509 if it merged first, said which), cold and warm, with the split of where one request's time goes
  Proof: readiness table first (expected next to live: build and commit, the copied trace database's size, call count and newest call, the temp home, the port, the browser, the machine quiet: no gate or build running, the installed board's collect not mid-run); then at least 5 runs per case (cold: board restarted before each; warm: page reopened later, as the board serves it) with median and spread, after an A/A run of the same case twice to state the noise; the split from timers in the code or a profile, summing to within 10% of the request's time. Records in `run/` and a `Found:` log entry. A run whose spread exceeds the effect is no measurement.
- [x] After: the same cases on this branch, same data copy, same machine and method, each at least 10x faster than before (median), cold and warm (warm: reopened later, as the board serves it)
  Proof: matching readiness tables on both sides, the before and after medians with spread side by side in report.md's Verified section, and the ratio per case; the verdict per case is "10x met", "not met" or "can't decide" (spreads overlap the 10x line). Any case not met is named with why.
- [x] The page's numbers are unchanged: for the same filters the Overview, By braid table and drill show the same figures as `main` and as `braid stats`
  Proof: the JSON of `/api/metrics?days=7` (with and without `compare=1`), `/api/metrics/drill?days=7` and `/api/metrics/control` from the before and after builds on the same data copy and the same fixed clock, diffed to no difference (apart from fields that state time of answer, named); plus the 0132/F tiles-versus-stats check rerun; a known bad case (one priced call dropped from the copy) shows a difference, so the diff can fail.
- [x] Rewritten functions give the same results: a test per rewritten function compares the old and new result on a fixture, and fails on a planted difference
  Proof: the gate's test output; each new test shown failing on a changed fixture in the log.
- [x] No trace schema change, or migration 2 approved by the coordinator before it was written
  Proof: `git diff main -- src/trace/db.ts` in report.md, empty or the approved migration with the coordinator's answer linked.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.

## Plan

1. Measured first (log: Found 2026-12-06): the cost is compute over the call rows, not SQL, and it grows faster than the range: grouping appends with `[...old, c]` (quadratic: `all` programmes 14 days 95 s), each call is priced by filtering and sorting the price rows, the limit calibration reads a week of every call per request, every metric rereads the same calls, and the item facts (`gh pr list` by `spawnSync`) block the board's loop for 3 to 5 s of a cold open. The board's own refresh also stalls its loop (up to 15 s of git process starts in one tick).
2. Fix in order of that share: linear grouping (`src/trace/group.ts`); a per-model, per-day price index (`priceIndex`); the calibration and the range reads kept in the process while the trace database file is unchanged (`src/trace/fingerprint.ts`); the item facts read in a worker thread from the board's start, kept 5 minutes, served stale, the page asking again while they are pending; at most 4 `git` starts at once in the board's reads (`gitio.ts`).
3. Prove: before and after in a headless browser on the isolated board (run/measure.mjs, run/matrix.mjs: interleaved random order, A/A of the same build), output equality of the endpoints with a known bad case (run/equal.mjs), a test per rewritten function (test/metrics-speed.test.ts), the gate.
4. No trace schema change; no new state kind (in-process caches only).

## Autonomy

PM-run (thread 9b3a8157-f696-45de-ac39-f35a4a90cf9b): security, data and outward: always ask. architecture, dependency and scope: ask when expensive to reverse (the platform or technology, the form of the product, a contract with another braid); scope: also ask for any change to the goal or the Completion boxes; otherwise decide and log it. Before merging a story or the final PR into main, send the PM the PR and its head, and merge only on the PM's go.
