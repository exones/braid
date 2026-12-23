---
id: '0097/D'
title: "The board's event loop never blocks"
status: Planned
labels: ["kind:story", "tier:L", "experiment"]
dependencies: []
order: 40
---

## Goal

The board's process never blocks its event loop on a `git`, `gh` or `t3` process or a file read: every spawn on the board is asynchronous, the costly ones run off the main thread or under a cap, and no read starts an unbounded burst of processes. Requests then never wait behind a refresh. Leftovers jni7 and 5phl (spawning stalls the loop 0.2 to 1.6 s per refresh on Windows; 0141 measured Metrics answers waiting 200 to 520 ms behind it), zqfe (unbounded `thread show` for failed threads) and d1zk (the CLI path shows every recorded thread on the first read and unknown threads on every read).

Expected size: about 400 lines in 9 files.

## Start here

- The braid's [background.md](../background.md): today's steady-state numbers and the list of synchronous calls still on the board's process.
- `src/braids/gitio.ts`: `gitSync`, `gitAsync` with its cap (`MAX_GIT_AT_ONCE`, 0141), `catBatch`, `catBatchSync`; `src/board/item-facts.ts` and `src/braids/heartbeat.ts`: how braid already uses worker threads.
- The board's synchronous calls: `gitSync` in `src/board/done.ts` and `src/board/plans.ts` (`readPlans`, called on every refresh from `src/commands/board.ts` `repoSources`), `runGh` (spawnSync) in `src/board/switch.ts`, `readFileSync` of static files in `src/commands/board.ts`; `rg -n "Sync\(" src/board src/commands/board.ts` for the rest, and anything they call.
- `src/board/failure.ts` (zqfe) and `src/board/t3.ts` `readFresh` with its record reads (d1zk); `pool` there is the 6-at-a-time cap.
- 0141's report and `run/` folder (`braids/0141-metrics-page-opens-ten-times-faster/`): how the stall was measured.

## Change

- Measure first: an event-loop delay monitor in the board (`perf_hooks.monitorEventLoopDelay`), its p99 and max per minute written to the board's log, so the stall is visible in the service log and in this strand's runs.
- Every `git`, `gh` and `t3` call the board's process makes (reads, refresh steps, actions, wakes) is asynchronous; synchronous ones move to the async runners or into a worker thread.
- If async spawn alone still stalls the loop on Windows (jni7: `spawn` itself costs the loop time), the board's spawns run from a worker thread, under the existing caps.
- Static files are read once and kept, or read asynchronously.
- `failure.ts` reads failed threads under the same 6-at-a-time pool (zqfe).
- d1zk: the CLI path remembers threads T3 says it doesn't have, like finished ones, and spreads the first read's record shows over refreshes.
- Shared: `src/braids/gitio.ts`'s runners (every braid command): synchronous callers outside the board keep working unchanged.

## Already decided

- Related to 0088 (braid tidies up after itself in T3): 0088/A adds `-c core.fsmonitor=false` to gitio's argument list; any new runner here uses that list. 0088/E later changes `src/board/tidy.ts` only.
- The board's refresh cadence (30 s, the full T3 list every 5 minutes) doesn't change.
- A worker thread is internal shape, not a new process.

## Out of scope

- The board's start and its action endpoints (0097/E); the CLI commands' own git calls (0097/C).

## Completion

- [x] The board logs its event-loop delay (p99 and max) once a minute
  Proof: a test with a fake clock and a blocking step shows the line; the live board's log shows the lines during the load run below.
- [x] No synchronous `git`, `gh` or `t3` spawn and no synchronous file read of a static file remains on the board's request or refresh path
  Proof: a test runs a board refresh and a page request with `spyOnGit` and a gh/t3 runner spy that flag synchronous calls (`noteSyncGit`), and finds none; it fails on main. `rg` over `src/board` and `src/commands/board.ts` lists the remaining `Sync(` calls with why each is off those paths.
- [ ] With three gates running, the board's event-loop delay stays under 200 ms at p99, and `/`, `/api/projects`, `/api/all` and `/api/metrics` answer within 1 s at p99, over 15 minutes of real 30 s refreshes
  Proof: an isolated board on a copy of the real projects' data (as 0141 did; never the user's service), on main and on this branch, same data, same three gates (`npm run verify` in three separate scratch checkouts), each run 15 minutes, with a readiness table per side (CPU load band, gates running, refreshes seen, T3 signed in); request latencies by a probe every 2 s and the loop-delay lines from the log. A known bad case first: the probe sees a deliberate 2 s blocking step.
  Waits for a quiet PC (the PM, funny-blanket-ay2d).
- [x] Failed-thread reads run at most 6 at a time, and the CLI path doesn't ask again about a thread T3 says it doesn't have
  Proof: tests count concurrent `thread show` calls for 20 newly failed threads (at most 6), and calls for a deleted thread across three reads (one); both fail on main.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [ ] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
  Passed before the last review round; not run at its code, because the user stopped local tests on 2026-12-23. CI's full run stands in for it.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.

## Plan

1. Measure what holds the loop today, on an isolated board over copied data (`run/prepare.mjs`, `run/board.mjs`, `run/probe.mjs`), then a CPU profile.
2. `src/braids/offthread.ts` with its worker: `execFile` in a worker thread, turned on only by a real `braid board` run; elsewhere the same call runs on the main thread as before. `gitAsync` and `catBatch` (now under the same cap of 4), `runGhAsync`, `runT3` and `runTailscale` go through it.
3. The two synchronous writes and reads left in the refresh's steps become asynchronous: the snooze teller's record (`writeTold`) and the size valve's hand-off lookup (`newestHandoff`).
4. Static files are read asynchronously; the board's service log gets the loop delay each minute (`src/board/loop-delay.ts`).
5. d1zk in `src/board/t3.ts`; zqfe is already capped at 4 on main, so only a test pins it.
6. Three gates and 15-minute runs, main and branch interleaved, each side twice.

The Go, Hold, queue and close actions keep their synchronous reads and writes (shared with the CLI): listed in report.md for 0097/E.
