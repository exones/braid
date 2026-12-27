# 0201/G report: a trace collect takes seconds, not minutes

A whole collect on a copy takes about 10 s (first) and 8 s (second), against 306 s and 316 s before, with the same `messages` rows.

## What changed and why

The collector searched T3's messages for the message that carries each request with one `LIKE` scan per request and name, for up to 400 requests. That was nearly all of a collect, and the board starts one every 5 minutes, never two at once, so it kept a processor core busy.

In `src/trace/messages.ts`:

- **One pass** over T3's user messages matches the names of all requests in memory. The matches are those of the old search: the raw JSON text, the case of ASCII letters ignored, the first 5 messages per name by time from 1 minute before the request, the first 400 requests.
- **Memory is bounded:** rows are streamed. A message between agents keeps only its label and length, and a message that holds no searched name is dropped.
- The pass reads without `ORDER BY`: T3's messages have no index on the time, so sorting would copy every payload into a sorter. Each name keeps its earliest 5 itself.

No change to stored data, a format or a command. T3's database is only read.

## Results

Three runs before (`c1c3e596`) and three after (`72bc44bb`), each on a fresh copy of the trace database and the same copy of T3's (one `VACUUM INTO` each: 122 MB and 8,771 MB), with no cache. Median and range. **Three runs give an indicative verdict.**

| | Before, first | After, first | Before, second | After, second |
|---|---|---|---|---|
| Duration, s | 306.3 (300.1 to 317.3) | 10.1 (9.2 to 10.8) | 316.0 (294.3 to 332.6) | 8.2 (7.7 to 8.6) |
| Processor time, s | 303.1 (296.2 to 313.4) | 9.5 (8.8 to 10.1) | 313.4 (292.7 to 328.8) | 8.3 (7.7 to 8.4) |
| Peak working set, MB | 300 (248 to 307) | 232 (230 to 233) | 297 (263 to 302) | 236 (224 to 316) |
| Longest write lock, ms | 576 (391 to 578) | 361 (359 to 424) | 314 (280 to 326) | 281 (281 to 313) |
| Machine busy during the collect, % | 23 (21 to 26) | 31 (22 to 41) | 26 (19 to 30) | 26 (15 to 28) |

**Faster** (indicative): the ranges do not overlap; after/before by the medians is 0.03. Every collect after is under 30 s and every lock under 1 s. The largest single peak was 307 MB before (302 MB in another run) and 316 MB after (one second collect; the next largest after was 236 MB), far inside the 100 MB allowed.

Each run, in order (first / second collect):

| Run | Started (local) | Load before, % | Duration, s | Processor, s | Peak, MB | Lock, ms |
|---|---|---|---|---|---|---|
| 1 before | 15:46 | 11 | 317.3 / 294.3 | 313.4 / 292.7 | 248 / 297 | 576 / 280 |
| 1 after | 15:56 | 16 | 9.2 / 7.7 | 8.8 / 7.7 | 233 / 236 | 361 / 281 |
| 2 before | 15:57 | 14 | 300.1 / 332.6 | 296.2 / 328.8 | 300 / 302 | 578 / 314 |
| 2 after | 16:10 | 27 | 10.1 / 8.2 | 9.5 / 8.3 | 232 / 316 | 359 / 313 |
| 3 after | 16:11 | 18 | 10.8 / 8.6 | 10.1 / 8.4 | 230 / 224 | 424 / 281 |
| 3 before | 16:12 | 22 | 306.3 / 316.0 | 303.1 / 313.4 | 307 / 263 | 391 / 326 |

**Rows.** On fixed inputs, 24,387 `messages` rows from each build, **0 different** after the first and after the second collect, with the stored watermark, status and session lists equal. One changed value is reported as 1 row different.

**Where the time goes** (a trial with `--profile`, one run each, not a measurement; log of 2026-12-26): before, the message step took 333 and 317 s of 337 and 320 s; after, 6 s of 10 and 8.5 s. Transcripts took about 1 s, the programme ties up to 1.6 s. No other step comes near 10 s.

## How it was measured

`run/measure.mjs`, with `run/copy.cjs`, `run/usage.cjs` (processor time and peak working set, as the system counted them) and `run/lock-probe.cjs` (0201/F's probe). Raw values: `run/result.json`. Node 26.13.0, Windows, 24 logical processors, 135 to 150 GB free.

- **Timed runs** were whole collects: the computer's Claude Code transcripts and Codex sessions read in place (only new bytes: 16 to 23 files in a first collect), braid's project list, and a copy of T3's provider caches. The collector opens transcripts for reading only, and reads the listed checkouts with file reads and Git commands that change nothing.
- **Row comparison** ran on fixed inputs (no transcripts, project list or caches), before the quiet window. Those two runs are not in the timed figures: before 356 and 328 s (57% busy before it), after 6.7 and 6.4 s; peaks 296 and 344 MB before, 237 and 230 MB after.
- **Command:** `node run/measure.mjs --data <dir> --real-home <home> --seed 1 --budget 10` for the first fixed run, then `--no-aa --budget 0.01`, one run per call. Order: before, after, before, after, after, before.
- **No noise (A/A) run:** the PM decided to leave it out to fit the quiet window. The spread of the three "before" runs stands in for it.
- **Load:** the board stayed on. Its own collect (the installed old code) was seen holding one processor core during part of the window. Before each run it waited unless a 15 s sample showed at most 25% busy; two checks, at 30% and 29%, made it wait. The "2 after" run passed that check, but the script's own 2 s sample then read 27%. No run was dropped.

## Validation

Two new tests in `test/trace-messages.test.ts`, both failing on the code before: the pass against one `LIKE` search per request and name (letter case, a name with `%`, `_` or a quote, the sixth match, a message before the range), and 240 MB of message text read under a 96 MB heap.

## Docs

None made untrue, none updated.

- Unchanged: `README.md`, `docs/getting-started.md`, `docs/cli.md`, `docs/board.md`, `docs/autonomy.md`, the CLI's help text, `docs/development.md`, `docs/decisions.md`, `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md`.

For later items:

- **Only the oldest 400 requests are searched.** The review found about 800 requests in the window of this repository's record, so the newest get no carrier message. The window reaches back to early November because of a T3 message whose run has no end stored. The limit is unchanged here, since lifting it changes rows.
- **Two tests in `test/trace-messages.test.ts` don't work run alone by name** (`--test-name-pattern`): "many large messages are never all in memory" fails, and "an event written during a collect is stored" hangs. In the whole file both pass. Inferred: the scratch folder is removed before such a test runs (seen for the first; not checked for the second).

Needs the user: none

## Impact

- components: `braid trace collect`, which the board's ticker starts. `collectMessages` has that one caller (`src/commands/trace.ts`); `carriersOf` is new and exported for the test. Searched for `collectMessages`, `requestRows` and `trace/messages` in `src`, `test` and `scripts`.

## Verified

- Duration, processor time, peak, lock, load and order: "Results", `run/result.json`.
- Rows equal, and the check catches a changed value: `run/result.json`, `equality`.
- Memory test and the limits test: `braid gate -- npm run test -- test/trace-messages.test.ts`, 13 of 13; on the code before, those two fail (`carriersOf` missing; `ERR_WORKER_OUT_OF_MEMORY`).
- Worker gate: `braid gate` (`npm run typecheck`: `tsc -p tsconfig.json --noEmit && tsc -p web/tsconfig.json --noEmit`) exit 0 on the product code, `72bc44bb`.
- Suites: `verify (ubuntu-latest)` and `verify (windows-latest)` passed on `9c8e2860`, which holds the final product code.
- The copies, both builds and the clone are deleted.

## Assumed or not checked

- inferred: the real board's collects (500 and 477 s) took longer than the copy's "before" (about 310 s) because its processor was busier then, not because of a step the copy lacks: its processor time was 488 and 467 s for the same single-threaded work, the trial with every input showed no other step near 10 s, and load was not recorded at the time.
- assumed: the real board's collect takes about as long as the copy's "after". It is seen only after the install.
