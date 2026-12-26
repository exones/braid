With `braid pace on`, a new story or strand now starts only when a place is free. A worker's launch without one exits 4, makes no branch, changes no status and puts the braid in its programme's line; `braid queue --take` passes over braids that need a place and says why. When a place is free, one PM is told, for one named braid. `shadow` and `off` behave as before, and nothing was switched on.

What changed:

- **The gate** (`src/pace/gate.ts`): a launch takes its place under the lock of `pace.json`, before the branch is made. The place is let go when the branch can't be made, or when no worker is counted within 20 minutes.
- **Who goes ahead without a free place:** every role but a worker, an item the count already shows, an item with a recorded worker or an open PR that was worked on in the last 24 hours, and a launch with `--over-places`.
- **Quiet items** (0135/L, merged in here): an item with no agent and no sign of work for 24 hours holds no place, so its next launch waits like a new item's, and a take of its braid needs a free place. A message to a thread needs none, as before. A quiet item launched since the last count is no longer named as quiet.
- **`braid queue --take`**: started braids first, then the line's order. A braid whose next step needs no place (an item of it has a worker and isn't quiet, or only the final PR is left) is given out. `--take <number> --over-places` takes one the user asked for by name and tells the coordinator to launch with the same flag.
- **Two takes at once:** a take keeps its place under the lock of `pace.json` before the braid leaves the line. The one that loses takes nothing, says why and leaves its line as it is. A take whose line change fails, or that ends with another braid, gives the place back.
- **Turns** (`tick.ts`, `queuewake.ts`): the acting board offers a free place to one programme: started before new, then fewer places in use, then the longest wait. It is kept in `pace.json`, so a restarted board doesn't tell a PM twice. After 30 minutes the next programme is told.
- **When the places aren't known** (no acting board, no or an old count, a project that can't be read, an unreadable `pace.json`), the launch or the take goes ahead and says so in one line. A take does the same when `BRAID.md` names no provider for the worker.
- **The page:** the panel's line says what the mode does; the Queued lane says why nothing new starts, as in the mockup.
- **The log:** a row per refusal, start, take over the places and message.

Docs updated: `README.md`, `docs/cli.md` (a new section, Waiting for a place), `docs/board.md`, `docs/braids-format.md`, `docs/decisions.md` (D0135.6), the help in `src/cli.ts` and the usage lines. Checked and unchanged: `docs/getting-started.md`, `docs/autonomy.md`, `docs/development.md`, `docs/roadmap.md`, `docs/npm-distribution.md` (none names the pace's modes or a launch's exit codes).

Size, without 0135/L: about 910 changed lines of source, page and docs and about 670 of tests, over the 350 expected and past twice that; the coordinator accepted it as one PR. The scope is the brief's; the growth is the turns, the take's "next step" check and the tests per role, mode and failure.

Decisions:

- A free place is kept 30 minutes for the programme that was told, and a launch of another programme is refused meanwhile (a started braid still goes before a new one), so the message stays true.
- A programme that took nothing isn't told again for the same braid until the places have filled up or 4 hours have passed.
- A relaunch of an item worked on in the last 24 hours goes ahead even when its place was let go meanwhile (its PR waited for the user), so the count may pass the limit for a while.
- The launch and the take leave out the braid's own finished items, because the count is up to 30 seconds old.
- Whether an item of a waiting braid is quiet is worked out from its own signs (`workedLately` in `src/pace/taken.ts`), not read from the stored `quiet` as 0135/L's report proposed. The count leaves out every braid in the line, so none of its items is ever in `quiet`, and a take would have passed each old one without a place. No key was added for it.
- Those signs are the count's, without T3's list of runs, for the board and the take alike, so both give the same answer. A launch also uses the runs T3 gave it. So a braid in the line whose worker ran in the last 24 hours, but left no commit, event or log entry and was launched earlier, waits for a place.

For later items:

- 0135/D (skill text): `braid launch --role worker` can exit 4 with the mode `on`: the coordinator ends its turn, the braid is in the line already and the PM's go wakes it. `--over-places` is only for a braid the user asked for by name. A PM is told `Queue: a place is free on …` and takes with `braid queue --take --programme <slug>`.
- 0135/K (one order): `turnsAfter` in `src/pace/gate.ts` is the one place that orders the waiting braids, and `next` in `pace.json` the braid the page names.

Needs the user: none

## Impact

- components: `braid launch` (exit 4, `--over-places`), `braid queue --take` (`--over-places`, started braids first with the mode `on`), `braid pace`, the board's tick, queue wake, limits panel and Queued lane. Searched with `git grep` for `launchCommand`, `queueCommand`, `paceTick`, `readPace(`, `queueWaker`, `PaceProviderView`: `launchCommand` is called by `src/cli.ts` only; `queueCommand` by `src/cli.ts` and `src/board/lane-moves.ts`, which never takes; `paceTick` and `queueWaker` by `src/commands/board.ts` only. The board's Wake steps get the project's name as a new optional field.
- data: `pace.json` gains `claims`, `turns` and `next` per provider beside 0135/L's `quiet` and `unchecked`, its version stays 1. Readers and writers: `src/pace/state.ts` and, through it, `tick.ts`, `refresh.ts`, `view.ts`, `gate.ts`, `src/commands/pace.ts`. The plan file's `queue:` line is written only through `editQueue`, as before, by `pmWaitCommand` (a refused launch) and the take; its format is unchanged. The decision log uses columns and kinds it already had, so no migration.
- components, shared: `nextStart` now takes a test of the item instead of a set of launched ids; `git grep nextStart` shows its two callers, `src/board/queuewake.ts` and `src/commands/queue.ts`, both changed. `takenIn`, `countPlaces` and `workerProvider` keep 0135/L's behaviour.
- upgrade: a `pace.json` without the new keys reads with none of them.
- docs: the files above.
- client communication: running coordinators and PMs need the words of 0135/D before the mode is turned on.

## Verified

- The worker gate passes on the final code: `braid gate` ran `npm run typecheck` (both TypeScript projects), exit 0, no errors. It runs no tests.
- The braids are valid: `braid check` printed `braids OK: 190 braids, 442 strands`.
- The tests of the six Completion boxes that were there before the merge of 0135/L passed on both systems at c58ad26d: [CI run 51795000026](https://github.com/exones/braid/actions/runs/51795000026). Ubuntu: 3058 tests, 3052 passed, 0 failed, 6 skipped. Windows: 3058 tests, 3055 passed, 0 failed, 3 skipped. The three tests of the last fix round (two takes at once, the judgement under the lock, the provider that isn't named) were looked up by name in both logs; the others were at 60707e2e ([run 51788821535](https://github.com/exones/braid/actions/runs/51788821535)).
- The merged code, at ef4c6994: [CI run 51810024348](https://github.com/exones/braid/actions/runs/51810024348). Ubuntu, and Ubuntu with Node 24, each: 3190 tests, 3183 passed, 1 failed, 6 skipped. The one failure was a wrong expectation in `--take: a quiet item needs a free place…` (`test/queue-take-wake.test.ts`): its last case, the mode `shadow`, expected started braids first, which only `on` does; its three cases with `on` passed before it. It is corrected since, with no change of the code. The other tests for quiet items passed in both logs, looked up by name: `a quiet item waits for a place at its next launch…`, `who waits for a place…`, `whether an item was worked on in the last 24 hours…`. The Windows job was still running when this was written.

## Assumed or not checked

- assumed: every test passes on both systems. No test runs on this computer, so CI on the PR's final head is the proof, also of the Completion box for quiet items, which is ticked ahead of it: without that CI green the PR isn't merged.
- not checked: a take of a braid recorded as waiting outside the line (before 0171) whose lift fails with an error: its place then stays kept until its 30 minutes are over.
- not checked: the page in a browser; the test renders the Queued lane's line and compares the panel's words. No screenshots.
- not checked: a real board with the mode `on`; the machine's mode stays `shadow`.
