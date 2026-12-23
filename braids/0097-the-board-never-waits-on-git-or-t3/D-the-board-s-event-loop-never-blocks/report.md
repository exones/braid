The board's event loop is no longer held by the start of `git`, `gh`, `t3` and `tailscale` processes, by static files, or by work repeated for every request. **The load measurement (box 3) is still open: it waits for a quiet PC (the PM, funny-blanket-ay2d), and this PR merges only after it.**

What changed, and why:

- **Processes start in a worker thread** (`src/braids/offthread.ts`, on only in a real `braid board`). On Windows the start itself holds the thread that makes it, however asynchronous the call: main started about 147 processes a minute on the loop. The caps stay (4 `git` at once, now `cat-file --batch` too). If the thread stops, what it ran fails with a reason and the next call starts another one.
- **JSON is written once per snapshot**, not per request (900 KB for `/api/all`, 208 KB for the project list in it).
- **`.braid/resumed.json` is read at most twice per programme in one board read**, not for every card.
- **The Metrics page** no longer counts the whole trace table to see whether it changed, and its view is made again only when the data did.
- **The last synchronous steps of a refresh** are asynchronous: the record that a snooze message was sent, and the size valve's look for a hand-off. Static files are read asynchronously.
- **One log line a minute** says how long the loop was held (the service's log, or with `BRAID_BOARD_TIMINGS=1`).
- **Thread reads over the `t3` command line** (d1zk): a thread T3 says it doesn't have is remembered like a finished one; a board's first read asks about 12 records, the next reads about the rest, which count as not read until then. A command still asks about all.

Runs so far, one each, so **no verdict**, and none on the final code (`run/results.md`; three gates, 15 minutes, CPU median 97 to 100 %):

| Run | Loop delay p99 / max | Answers p99, per path |
| --- | --- | --- |
| A1, main | 163 ms / 4.8 s | 2.7 to 3.2 s |
| B1, the worker thread only | 117 ms / 4.8 s | 2.4 to 3.1 s |
| B2, with the kept JSON, the facts and no table count | 139 ms / 2.5 s | 755 ms `/api/projects`, 789 ms `/api/all`, 1096 ms `/api/metrics`, 1100 ms `/` |

The loop delay was under 200 ms on main too, so that half of box 3 doesn't tell the sides apart. B2 missed the 1 s limit on two paths; the kept Metrics view and project list came after it, from reading the code and the profiles. In A1 and B1 `/api/metrics` was an empty page: the copied trace database is of a newer schema than both builds read. The copy is fixed and the summary now flags an empty page. In B1 three requests of one moment failed (no reply) after a 4.6 s stall; A1 and B2 had none.

**Box 4, what can't fail on main:** failed threads were already read 4 at a time there (`AT_ONCE` in `src/board/failure.ts`, through `pool`), so the test with 20 failed threads passes on main as well. It holds because every such read goes through that one pool; the test now pins it. The missing-thread test does fail on main.

**Synchronous calls left** (`rg "Sync\(" src/board src/commands/board.ts`), and why each is off the request and refresh paths or no process and no static file:

- Actions only (for 0097/E, below): `readPlansSync` in `held-moves.ts`, `holding.ts`, `switch.ts`; `gitSync` in `plans.ts`, which only `readPlansSync` uses; `spawnSync` of `gh` in `github.ts` (`runGh`).
- Start and stop only: `address.ts` (`whoami`, `icacls`, the address file), the page's `existsSync` in `runBoard`, `existsSync` of the watched folder.
- `gitSync` in `done.ts` is `doneDate`'s fallback for a caller that didn't prefetch; the board prefetches (the refresh test sees no synchronous git).
- Small state files of a refresh, no process and no static file: `acting.ts`, `ghcache.ts`, `signals.ts`, `tidy.ts`, `inputs.ts` (`BRAID.md`), `existsSync` in `done.ts` and `t3.ts`. A few KB each; in the profiles single ones took long only when the whole machine stalled.

Decisions: no user decision. Mine are in the log (`Decided:`): the worker thread only in a real board run; missing threads remembered like finished ones; 12 records in the first read, only in the board; the loop line only in the service's log or on request; the Metrics view kept until its data changes.

Files changed: `src/braids/offthread.ts`, `src/braids/offthread-worker.ts`, `src/board/loop-delay.ts` (new); `src/braids/gitio.ts`, `src/braids/snoozes.ts`, `src/commands/board.ts`, `src/commands/handoff.ts`, `src/board/{github,inputs,metrics,snoozetell,t3,tailnet,valve}.ts`, `src/trace/fingerprint.ts`, `docs/board.md`; tests `board-loop`, `board-offthread` (new), `metrics-speed`. `inputs.ts`, `metrics.ts` and `fingerprint.ts` weren't in the first file list.

For later items:
- 0097/E (The board answers at once after a start, and its actions): Go, Hold, Release, Queue, Close, "Only <n>" and the moves between lanes still run `git` and `gh` synchronously on the board's process (`src/board/switch.ts`, `holding.ts`, `held-moves.ts`, `lane-moves.ts`, `moves.ts`, `planqueue.ts`, `src/braids/holds.ts`), as do the request writes behind some actions (`openRequest`, `writeSnooze`) and `whoami` and `icacls` at the start.
- The size valve reads T3's own database synchronously, at most once a minute (`t3dbUsage` in `src/board/valve.ts`); that file is several GB, and its cost on the loop isn't measured. A worker thread would take it off.
- `readProjects` resolves every project's real path several times per T3 read (`samePath` in `src/projects/list.ts`); one burst took 1 s in a profile under load. Resolving each once would do.
- `quiet()` in `test/board-address.test.ts` swallows all standard output, also the test runner's own report of an earlier test, which then goes missing from the count without a failure; `board-offthread.test.ts` lets the runner's bytes through.

Needs the user: none

## Impact

- components: the board. The commands keep starting their processes directly. Shared pieces, by `rg` for each name in `src`: `gitAsync` and `catBatch` (every asynchronous reader; same results, compared in `board-offthread.test.ts`), `runGhAsync`, `runT3` and `runTailscale` (the commands too; the worker is off there), `readT3` (only the board passes `firstShows`), `writeTold` (only `snoozetell.ts`), `newestHandoff` (only `valve.ts`), `dataFingerprint` (`metrics.ts`, `calibrate.ts`, `stats.ts`; `braid stats` doesn't use the kept reads).
- data: none changed; `writeTold` writes the same event under the same lock, asynchronously.
- docs: `docs/board.md`, "Refresh" and "Metrics".

## Verified

- The gate, `npm run verify -- -Tests <17 files>`: exit 0, 223 tests, 223 passed, 0 failed, 0 skipped, 21.7 minutes on the busy machine. The picker suggested 149 files (`gitio.ts` and `board.ts` are imported almost everywhere). Run: `board-loop`, `board-offthread`, `board-async`, `metrics-speed`, `metrics-page`, `board-projects`, `board-cheaper-reads`, `board-sprinter`, `board-t3-mcp`, `t3`, `snooze`, `board-valve`, `board-tailnet`, `board-address`, `github`, `git-cached-per-root`, `programme-switch`: the tests of the changed functions and of the answers they serve. The other suggestions only import a changed file; CI runs them.
- The loop-delay line comes once a minute and shows a blocking step: `board-offthread.test.ts`; live lines in the logs of the B runs, for example `event loop delay: p99 73 ms, max 2188 ms`.
- No synchronous `git`, `gh` or `t3` and no synchronous static read in a refresh, its steps and a page request: `board-loop.test.ts`; on main it lists the synchronous `git` calls of the snooze record and the hand-off lookup and the static file's two reads.
- Kept JSON, facts, fingerprint and Metrics view: four tests in `board-loop` and `metrics-speed`, each failing on main's build (2988 of 2988 characters written again; 4 reads of `resumed.json`; `COUNT(*)`; a new view for unchanged data).
- A deleted thread is asked about once in three reads; 20 failed threads at most 6 at a time: `board-loop.test.ts`.
- No process starts on the loop: 0 a minute in B1 and B2, 147 in A1: `run/results.md`.
- The probe sees a 2 s blocking step (the known bad case): `run/results.md`, run `bad`.
- Docs checked: `docs/board.md` updated. Unchanged, searched for the event loop, processes, thread reads, the log and Metrics: `README.md`, `docs/getting-started.md`, `docs/cli.md`, the CLI's help, `docs/autonomy.md`, `docs/development.md`, `docs/decisions.md` (the user decided nothing new here), `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md`.

## Assumed or not checked

- Box 3: that `/` and `/api/metrics` are now under 1 s at p99 is inferred from the cause, not measured. If they aren't, this needs another round.
- That the branch is faster than main: not decided, one run each at different loads.
- assumed: the new worker thread behaves on Linux as on Windows; the tests ran on Windows only, CI runs them on Ubuntu.
- The first runs of the new `braid board` test used my real home folder: it wrote a board address file there and removed it when it stopped. It uses a temporary home now; I found nothing left behind.
- The valve's read of T3's database was left out of every run.
