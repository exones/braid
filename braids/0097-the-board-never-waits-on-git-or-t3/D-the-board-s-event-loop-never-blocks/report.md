The board's event loop is no longer held by the start of `git`, `gh`, `t3` and `tailscale` processes, by static files, or by work repeated for every request. **The load measurement was not run on the final code.** Load runs are stopped on the PC, so the user moved it, unchanged, to 0097's own brief (humble-tiger-7wib). It must be met before the braid's final PR; nothing of 0097/D goes into `main` before that, also not in an early PR.

What changed, and why:

- **Processes start in a worker thread** (`src/braids/offthread.ts`, on only in a real `braid board`). On Windows the start itself holds the thread that makes it, however asynchronous the call: main started about 147 processes a minute on the loop. The caps stay (4 `git` at once, now `cat-file --batch` too). If the thread stops, its processes are killed (it held their timeouts), its calls fail with a reason and the next call starts another one.
- **JSON is written once per snapshot**, not per request (900 KB for `/api/all`, 208 KB for the project list in it).
- **`.braid/resumed.json` is read at most twice per programme in one board read**, not for every card.
- **The Metrics page** no longer counts the whole trace table to see whether it changed, and its view is made again only when the data did.
- **The last synchronous steps of a refresh** are asynchronous: the record that a snooze message was sent, and the size valve's look for a hand-off. Static files are read asynchronously. The snooze record, and the board's snooze action, write in a worker thread of their own (`src/braids/snooze-worker.ts`), so the record's lock is never held by the board's own thread for them (below).
- **One log line a minute** says how long the loop was held (the service's log, or with `BRAID_BOARD_TIMINGS=1`).
- **Thread reads over the `t3` command line** (d1zk): a thread T3 says it doesn't have is remembered like a finished one; a board's first read asks about 12 records, the next reads about the rest. Until then the braid of such a thread is read as while T3 is unread: it stays in its lane, no stall clock starts or stops for it or its programme, a Hold or limit pause of it isn't acted on, and Hold all doesn't say "held". A Hold or pause makes the next read ask about all of that braid's threads, so it waits one refresh. A command still asks about all.

Runs so far, one each, so **no verdict**, and none on the final code (`run/results.md`; three gates, 15 minutes, CPU median 97 to 100 %):

| Run | Loop delay p99 / max, whole run | Minutes at 200 ms p99 or more | Answers p99, per path |
| --- | --- | --- | --- |
| A1, main | 163 ms / 4.8 s | 3 of 15 | 2.7 to 3.2 s |
| B1, the worker thread only | 117 ms / 4.8 s | 1 of 15 | 2.4 to 3.1 s |
| B2, with the kept JSON, the facts and no table count | 139 ms / 2.5 s | 2 of 15, up to 475 ms | 755 ms `/api/projects`, 789 ms `/api/all`, 1096 ms `/api/metrics`, 1100 ms `/` |

**What decides the moved load measurement** is the p99 over the whole 15 minutes, from one histogram of the run, and each path's p99 over all its answers in them. The minutes at 200 ms or more are reported beside it and decide nothing. The loop delay was under 200 ms on main too, so that half of it doesn't tell the sides apart. B2 missed the 1 s limit on two paths; the kept Metrics view and project list came after it, from reading the code and the profiles. In A1 and B1 `/api/metrics` was an empty page: the copied trace database is of a newer schema than both builds read. The copy is fixed and the summary now flags an empty page. In B1 three requests of one moment failed (no reply) after a 4.6 s stall; A1 and B2 had none.

**The box on failed-thread reads, what can't fail on main:** failed threads were already read 4 at a time there (`AT_ONCE` in `src/board/failure.ts`, through `pool`), so the test with 20 failed threads passes on main as well. It holds because every such read goes through that one pool; the test now pins it. The missing-thread test does fail on main.

**Waiting for the `braid-requests` lock on the board's own thread.** A write there that waits synchronously stops the event loop. If the holder is an asynchronous write of the same process, it needs that loop to finish, so both hang for up to 60 s and the action fails with "is locked". The review found that the first version of this PR had added such a holder (`writeTold`).

- Synchronous waiters in the board's process, all of them actions:
  - Hold (braid, programme, all), Go and "Only <n>": `editView` in `src/braids/pauses.ts`, through `holds.ts` and `switch.ts`.
  - The request a Go opens when its text didn't reach every thread: `openRequest` in `holding.ts`.
  - Queue, Unqueue, Requeue, and a Hold or Go that moves the line: `liftQueue` through `src/commands/queue.ts`.
  - Backlog, Drop and Undo drop: `recordEvent` in `src/commands/moves.ts`.
  - Snooze: `writeSnooze`. Fixed here.
- Asynchronous holders on main before this PR, each a hazard for every waiter above, **left for 0097/E**: the Done recorder (`recordDoneAsync`); the wakes' marks and met conditions (`wake.ts`); T3 requests (`t3-requests.ts`); reminders (`remind.ts`), all of them now also right after a combined send, outside a refresh too (0190/B); the answer and close actions (`endRequestAsync`, `recordEndedAsync`).
- Made possible by this PR: `writeTold` as a holder, against all the waiters. Fixed at the holder: it runs in its own thread, so a waiter gets the lock when the write ends, as with another process's write. An asynchronous `writeSnooze` on the board's thread would have been one more such holder, so the action uses the same worker.
- The limits pause (`claimPauses`, `patchPause`, `clearPause` in `steerer.ts`, on the refresh path) changes local records only and doesn't take this lock.
- The same hazard exists on a programme's plan lock (`pm-<slug>`): the autonomy action holds it asynchronously (`editAutonomyAsync`), and Hold, Go and queue moves wait for it synchronously. It was there on main; for 0097/E.

**A remembered "no such thread" and what may go by it** (the third and fourth review rounds; the user's answers curly-river-0h45, with the PM's condition, and wooden-otter-yokc). Two things were wrong when 0097/J was merged:

- **The fault.** When T3 refused a read, `remember` (`src/board/t3.ts`) gave an old "no such thread" to a newer record of the thread, so the board didn't ask again for 5 minutes and could miss a running agent. It also turned CI red (`clean-guards`). Now `remember` knows whether the read got an answer; without one, an entry keeps its record's time. T3's own "no such thread" is kept as before.
- **The memory decided too much.** Cards and lanes still go by it, so the board doesn't ask about hundreds of old records at every read. Nothing that stops or releases a braid does. A board read now names the braids it left a thread out of for this reason (`T3.remembered`), and one question, `sureOf`, says whether a snapshot can tell what runs of a braid: not while one of its threads is unasked or remembered as missing. When it can't, `askNext` makes the next read ask about that braid's unasked threads, past the limit of 12, and about those T3 said it doesn't have; so do the reads of the 5 minutes after, so a Go pressed again a few refreshes later isn't refused again. Threads seen finished keep their own re-check: asking about them too made every read of a Hold all ask about all old records, and a read over 60 s is dropped, so a hold could have waited for ever (found in review).

| What decides | How it gets a fresh answer |
| --- | --- |
| Hold (`steerer.ts`) | Every hold waits for the read that asks T3 again (`sureOf`): a new one before it goes out, one already sent with its retries and late threads. Hold all's progress says "unknown" meanwhile, never "held" (`blind` in `holdall.ts`) |
| Limit pause (`steerer.ts`) | The braid is left out of this refresh's pause (`sureOf`) and paused at the next one |
| A programme's Release and Go (`releaseProgramme` in `switch.ts`) | Refused before anything is written, naming the braids: "T3 has to be asked about every thread of 0010 first; try again after the next refresh that can read T3". This also covers a thread not asked about yet, which counted as idle before: a braid with a running worker was put back into the line. `braid release --programme` reads T3 itself, asks about every thread and is never refused for this |
| Go of a braid, "Only", Go all, and Queue or To backlog on a held card (`knowsHeads` in `holding.ts`) | They don't ask who runs, only whom to tell: the threads the hold told, and the coordinator. A recorded sprinter may be that coordinator, so they are refused the same way when the snapshot shows no coordinator and `sureOf` says no |
| Clean (`clean.ts`, not changed) | Only the running board's own card read (`firstShows`) uses the memory; every other read asks T3 again about a thread it said it doesn't have. So clean is right even in the board's process |

**Clean, as its own process and in the sweep.** The memory is a variable of the process, so `braid clean` starts without it; its answers on disk (`cachedT3`) hold only T3's successful ones and serve only a dry run. The board's hourly sweep isn't on this branch: it is 0088's (`src/board/sweep.ts` on its braid branch, read there), and it starts `braid clean --yes` as a child process, so the same holds.

A thread T3 **refuses** when it is asked again counts as on main: no agent is shown there, and the hold, pause or Release goes on without it. That is leftover 2026-12-23-u2co, not built here.

**Checked against 0097/J** (the signed-in read finds every agent; a cut-off list or a refused thread is unread) and 0097/I (the runner's options by name), after merging both. What was gone through, where this change reads, keeps or hands on T3's answer:

| Place | An unread or partial answer |
| --- | --- |
| The missing-thread memory (`knownMissing`) | Filled only by T3's own "no such thread", now by 0097/J's rule for it (`showAnswered`), so "The calling thread was not found" no longer counts. A refusal or a stopped process is asked about again |
| Records left for later reads (`unasked`) | Their braids read as T3 unread; `unanswered` and `unread` are kept beside it (new test in `board-loop`) |
| A first read of a record that T3 refuses | The board shows no agent there until the next read, and the record no longer counts as unasked, so a waiting Hold goes ahead without it. The same on main (case S1). The board doesn't use `unanswered` yet, only the commands do: leftover 2026-12-23-u2co |
| Go and a programme's Release (`switch.ts`) | Refused until T3 was asked about every thread (above) |
| Process results from the worker thread | An exit code, a timeout and a lost worker thread arrive as errors, so the list reads as unavailable and a thread as unanswered |
| The board's signed-in read | Not changed here; it never sets `unasked`. A cut-off list falls back to the command line, where the first reads are partial and say so; signed in there is no memory of missing threads |
| Kept JSON, the kept combined answer, the project list | Keyed by the snapshot object; a new read, also an unread one, is a new object. They only show what the snapshot says |
| `readOnce` (`resumed.json`) and the kept Metrics view | Hold no T3 answer |
| The size valve | Skips a braid with an unasked thread. A refused one: as on main |

- **`signal`:** `accept`, `next` and the other commands pass it by name through `readFresh` and `cachedT3` to the runner, which then starts the process itself, so it can stop it. The board passes none, and only then does the process start in the worker thread. The merge had left a local `options` that hid the new parameter; it is renamed.
- **`sent`:** it stays in the notice gate and never crosses to the worker thread. The gate calls it when the runner's result is back, as before.
- **Once across a restart:** the gate, `wake.ts` and their marks are the merged code unchanged, and this change only moves the start of the `t3 thread send` process. A board that stops between the send and the end of its mark may send that wake again, as on main. inferred: so may a worker thread that stops during a send, because nobody knows whether it went; on main a send that times out has the same doubt.

**Synchronous calls left** (`rg "Sync\(" src/board src/commands/board.ts`), and why each is off the request and refresh paths or no process and no static file:

- Actions only (for 0097/E, below): `readPlansSync` in `held-moves.ts`, `holding.ts`, `switch.ts`; `gitSync` in `plans.ts`, which only `readPlansSync` uses; `spawnSync` of `gh` in `github.ts` (`runGh`).
- Start and stop only: `address.ts` (`whoami`, `icacls`, the address file), the page's `existsSync` in `runBoard`, `existsSync` of the watched folder.
- `gitSync` in `done.ts` is `doneDate`'s fallback for a caller that didn't prefetch; the board prefetches (the refresh test sees no synchronous git).
- Small state files of a refresh, no process and no static file: `acting.ts`, `ghcache.ts`, `signals.ts`, `tidy.ts`, `inputs.ts` (`BRAID.md`), `existsSync` in `done.ts` and `t3.ts`. A few KB each; in the profiles single ones took long only when the whole machine stalled.

Decisions: the user's, humble-tiger-7wib: "A. Move the load measurement, unchanged, to the braid, to be met before its final PR into main; merge #676." Mine are in the log (`Decided:`): the worker thread only in a real board run; missing threads remembered like finished ones; 12 records in the first read, only in the board; the loop line only in the service's log or on request; the Metrics view kept until its data changes; the snooze writes in a worker thread; an unasked thread makes its braid read as T3 unread; a braid's Go is refused only when no coordinator is shown; the tie between two copies of a branch left as it is.

Files changed: `src/braids/offthread.ts`, `src/braids/offthread-worker.ts`, `src/braids/snooze-worker.ts`, `src/board/loop-delay.ts` (new); `src/braids/gitio.ts`, `src/braids/snoozes.ts`, `src/commands/board.ts`, `src/commands/handoff.ts`, `src/commands/snooze.ts`, `src/board/{github,held-moves,holdall,holding,inputs,metrics,model,programme,snoozetell,steerer,switch,t3,tailnet,valve}.ts`, `src/trace/fingerprint.ts`, `docs/board.md`; tests `board-loop`, `board-offthread` (new), `metrics-speed`, `board-hold-all`, `board-no-false-stalls`, `programmes`, `board-steer`, `board-valve`, `programme-switch`, `board-line`, `reviews`, `t3-memory-clean` (new). `inputs.ts`, `metrics.ts`, `fingerprint.ts`, `snooze.ts`, `model.ts`, `programme.ts`, `holdall.ts` and `steerer.ts` weren't in the first file list; the last four have one to a few lines each for the unasked threads. The third round added `switch.ts`, `holding.ts` and `held-moves.ts`.

For later items:
- 2026-12-23-u2co: the board's cards, Hold, limit pause and Release could treat a braid with an `unanswered` thread as they treat an `unasked` one (`t3For`, `sureOf`). Today, as on main, a refused read shows no agent until the next one.
- 0097/E (The board answers at once after a start, and its actions): Go, Hold, Release, Queue, Close, "Only <n>" and the moves between lanes still run `git` and `gh` synchronously on the board's process (`src/board/switch.ts`, `holding.ts`, `held-moves.ts`, `lane-moves.ts`, `moves.ts`, `planqueue.ts`, `src/braids/holds.ts`), as do the request writes behind some actions (`openRequest`, `liftQueue`, `recordEvent`); together with the asynchronous writes of the same process they can hang the board for 60 s (the lock list above), and so do `whoami` and `icacls` at the start.
- The size valve reads T3's own database synchronously, at most once a minute (`t3dbUsage` in `src/board/valve.ts`); that file is several GB, and its cost on the loop isn't measured. A worker thread would take it off.
- `readProjects` resolves every project's real path several times per T3 read (`samePath` in `src/projects/list.ts`); one burst took 1 s in a profile under load. Resolving each once would do.
- Two copies of a braid branch whose last commits have the same second: every reader (`winners` in `src/braids/branches.ts`: cards, `braid view`, the hand-off lookup) takes the local one, also when origin's is ahead of it. On main too, and by its comment on purpose. It reads the older copy until the next commit; asking Git which is ahead, only on a tie, would settle it.
- `quiet()` in `test/board-address.test.ts` swallows all standard output, also the test runner's own report of an earlier test, which then goes missing from the count without a failure; `board-offthread.test.ts` lets the runner's bytes through.

- While a signed-out board hasn't asked about all threads of a braid (over the `t3` command line only):
  - The Start button of a To Do or Queued braid with such a record says "T3 isn't reachable" (`startOf` in `src/board/model.ts`, which gets `t3For`'s answer). The text isn't true then; it needs its own words. It goes away when the records are read.
  - inferred: a limit pause that waited for a braid (`sureOf`) records it one refresh after the others, as a second batch: its PM gets a second summary, and for a weekly window the user perhaps a second push. The batches could be joined per window.

Needs the user: none

## Impact

- components: the board. The commands keep starting their processes directly. Shared pieces, by `rg` for each name in `src`: `gitAsync` and `catBatch` (every asynchronous reader; same results, compared in `board-offthread.test.ts`), `runGhAsync`, `runT3` and `runTailscale` (the commands too; the worker is off there), `readT3` (only the board passes `firstShows`), `writeTold` (only `snoozetell.ts`, through `snoozeOffThread`), `writeSnooze` (`braid snooze` still calls it directly), `T3.unasked` and `T3.remembered` (only the board's reads set them; read by `sureOf`, whose callers are `steerer.ts`, `switch.ts` and `holding.ts`), `newestHandoff` (only `valve.ts`), `dataFingerprint` (`metrics.ts`, `calibrate.ts`, `stats.ts`; `braid stats` doesn't use the kept reads).
- data: none changed; `writeTold` writes the same event under the same lock, from another thread.
- docs: `docs/board.md`, "Refresh" and "Metrics".

## Verified

- CI's full suite on the final code (70b2c2ff; the commit after it changes only this folder), run https://github.com/exones/braid/actions/runs/51416261957: Windows 2085 tests, 2084 passed, 0 failed, 1 skipped; Ubuntu 2085 tests, 2083 passed, 0 failed, 2 skipped. Its log shows the fourth round's tests passed on both: "a hold never goes by a remembered 'no such thread'…" (`board-hold-all`), "a braid a hold waits for has its missing threads asked about again, not those seen finished" (`board-loop`), "…one T3 can't answer waits its turn" (`reviews`). So did the third round's, and the `clean-guards` test that had been red.

The third round ran test files by themselves on Windows, not the gate, before local tests were stopped on 2026-12-23 at 13:00 (the user's decision). The source is that of 8176f02d in all of these runs, so before the fourth round:

- `reviews`, `board-loop`, `programme-switch`, `board-hold-all`, `board-hold-go`: 132 tests, 130 passed. The 2 failures were tests of the memory that read as a command does; they read as the board now. `reviews`, `board-loop`, `t3-memory-clean`, `board-steer`, `board-hold-all`, `programme-switch` after that: 156 tests, 155 passed; the 1 failure was a wrong expectation in a new test of `board-loop`, corrected, and that test passed in the next run.
- The two tests of `clean-guards` that turned CI red, in one process (`--test-name-pattern="v0sg|one thread T3 gives no answer"`): 2 passed.
- Each new test fails without its fix. The 11 tests of this rule passed on the build; then one fix at a time was taken out of the built files: `remember` without the answer (1 failed), commands using the memory (2, clean among them), `askNext` not passing the memory (1), or lasting one read (1), `sureOf` without the remembered threads (6: hold, limit pause, Release and Go, a braid's Go, Queue and To backlog, the read itself), the hold's, the pause's, the Release's and the Go's question left out (1, 1, 1, 2), and a sent hold waiting too (1).
- Clean after a board read that remembered "no such thread" keeps the checkout of the thread that runs again: `t3-memory-clean.test.ts`.
- S2 of `run/unread.mjs` on this build: the running thread is found at the next read, as on main.

Before the third round:

- The gate at the merged code (5be654c77), `braid gate -- npm run verify -- -Tests <15 files>`: exit 0, 273 tests, 273 passed, 0 failed, 0 skipped, 15.6 minutes for the tests. The files: `board-wake-once`, `t3-agent-states-signed`, `t3-agent-states-cli`, `t3-cli-signed-read`, `board-loop`, `board-offthread`, `board-notices`, `t3`, `board-t3-mcp`, `board-hold-all`, `board-no-false-stalls`, `programmes`, `board-steer`, `board-valve`, `snooze`: the T3 reads and wakes that 0097/I and 0097/J changed, and this strand's tests that use T3's answer. CI runs the full suite, on Ubuntu and Windows; at 71a7281a it was red on both for the fault above.
- The full suite was never run locally. The gate before the reviews, at 80a23bb7, was `npm run verify` with 17 of the 149 files the picker suggested: 223 tests, 223 passed, 21.7 minutes. The review rounds ran the changed files' tests.
- What a refused read becomes, the merged build (5be654c77) and main's (f3b528d5) side by side: `node run/unread.mjs <dist>`. S1 is the same on both; in S2 the running thread was found at the next read on main and after 5 minutes on the merged build: the fault, fixed since (above).
- 0097/C's shared `git` settings (`CONFIG` in `src/braids/gitio.ts`) reach the worker thread: `gitAsync` passes them through `runProcess`, by reading the merged file.
- A process is dead on Linux too when its worker thread stops: `board-offthread.test.ts` in WSL (Ubuntu, Node 22.23.4), 5 tests, 5 passed; with the earlier assertion 1 of the 5 fails there, as in CI. It stays a zombie until the board exits, because the thread that would have collected it is gone.
- A limit pause waits for a braid with an unasked thread and comes at the refresh after (`board-steer`), and the size valve skips its coordinator (`board-valve`): each fails with its condition taken out of the build.
- `run/setup.mjs side` builds the checkout itself: a file and a line put into `dist` beforehand were not in the side it made.
- The loop-delay line comes once a minute and shows a blocking step: `board-offthread.test.ts`; live lines in the logs of the B runs, for example `event loop delay: p99 73 ms, max 2188 ms`.
- No synchronous `git`, `gh` or `t3` and no synchronous static read in a refresh, its steps and a page request: `board-loop.test.ts`; on main it lists the synchronous `git` calls of the snooze record and the hand-off lookup and the static file's two reads.
- The review's round: 7 test files, 95 tests, 95 passed (`board-loop`, `board-offthread`, `programmes`, `board-no-false-stalls`, `board-hold-all`, `snooze`, `git-pin`), then 7 more, 167 tests, 167 passed (`board-steer`, `board-stop`, `board-hold-go`, `lanes`, `board-valve`, `t3`, `programme-switch`). The full gate wasn't run again; CI runs every test.
- A snooze pressed, or a Hold written, while the board records an earlier snooze as told: two tests in `board-loop.test.ts`. With the build of 80a23bb7 both fail after 60 s with "the requests record is locked".
- A braid with an unasked thread: no stall and no lane move (`board-no-false-stalls`), no programme stall (`programmes`), a Hold waits and Hold all says unknown (`board-hold-all`). Each fails with the build of 80a23bb7.
- A process is killed when the worker thread that ran it stops: `board-offthread.test.ts`; it lives on with the build of 80a23bb7.
- The null hand-off lookup in CI: with the hand-off commit in the same second as the local copy's, the builds of main and of 80a23bb7 both return null; one second later both find it. On Windows the only failure at 80a23bb7 was the missing pin import. The fixture dates its commit later now.
- `run/setup.mjs` made the data and the gate checkouts in an empty work folder; `run/load.mjs` refused data prepared straight into `saved`, and a side with no `build.json`.
- Kept JSON, facts, fingerprint and Metrics view: four tests in `board-loop` and `metrics-speed`, each failing on main's build (2988 of 2988 characters written again; 4 reads of `resumed.json`; `COUNT(*)`; a new view for unchanged data).
- A deleted thread is asked about once in three reads; 20 failed threads at most 6 at a time: `board-loop.test.ts`.
- No process starts on the loop: 0 a minute in B1 and B2, 147 in A1: `run/results.md`.
- The probe sees a 2 s blocking step (the known bad case): `run/results.md`, run `bad`.
- Docs checked: `docs/board.md` updated. Unchanged, searched for the event loop, processes, thread reads, the log and Metrics: `README.md`, `docs/getting-started.md`, `docs/cli.md`, the CLI's help, `docs/autonomy.md`, `docs/development.md`, `docs/decisions.md` (the user decided nothing new here), `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md`.

## Assumed or not checked

- **Nobody saw the fourth round's tests fail without their fix,** and they never ran on this PC: the user stopped local tests. Only `npm run typecheck` ran here (exit 0); in CI they pass (Verified). Why each would fail without its fix, by reading:
  - `board-hold-all`, "a hold never goes by a remembered 'no such thread'…": with the old rule for sent holds, the refresh with a remembered thread already sends to the late worker, and the test expects no send there. With `blind` counting only `unasked`, Hold all's state isn't "unknown".
  - `board-loop`, "a braid a hold waits for has its missing threads asked about again, not those seen finished": with the old `again`, the read after `sureOf` asks about all 11 threads, and the test expects only the missing one, in two reads.
  - `reviews`, "…one T3 can't answer waits its turn": now a real refusal. If `remember` didn't move `asked` for it, the second read would ask 6 threads again instead of the other 4.
- inferred: with a signed-out board, a braid whose thread T3 keeps saying it doesn't have costs a hold already sent one skipped refresh about every five minutes, and Hold all's progress reads "unknown" for that refresh.
- inferred: a read that must ask about so many missing threads that it takes over 60 s is still dropped, and a hold of those braids waits. That needs hundreds of such threads in unfinished braids, or a very slow T3; not measured.
- The gate with the 15 named test files wasn't run for the third round: it waited for a slot from 12:42 and was cancelled when the user stopped local tests. So `clean-item`, the rest of `clean-guards`, `board-valve`, `programmes`, `board-no-false-stalls`, `board-offthread`, `board-wake-once`, `t3`, the two `t3-agent-states` files and the older tests of `board-line` were not run locally at this code. No local gate ran for the fourth round either. CI's full run passed them on both systems (Verified).
- That the hourly sweep starts clean as a child process: read in 0088's branch at a9fb4088, not run.
- The load measurement: **not run**, moved to 0097's brief (above). That `/` and `/api/metrics` are now under 1 s at p99 is inferred from the cause, not measured. If they aren't, the braid needs another fix before its final PR.
- The first box's proof also names the live board's log during the load run. That half comes with the moved measurement; the test and the B runs' logs (Verified) show the line until then.
- That the branch is faster than main: not decided, one run each at different loads.
- The worker thread on Linux: CI's Ubuntu run at cfad4b9c passed all tests but one, which found a difference: the killed process stays a zombie there (above). assumed: a zombie per lost call does no harm.
- inferred: killing a process whose worker thread stopped does no more harm than its timeout did, which killed it the same way.
- The first runs of the new `braid board` test used my real home folder: it wrote a board address file there and removed it when it stopped. It uses a temporary home now; I found nothing left behind.
- The valve's read of T3's database was left out of every run.
