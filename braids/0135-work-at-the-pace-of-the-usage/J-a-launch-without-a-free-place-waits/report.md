With `braid pace on`, a new story or strand now starts only when a place is free. A worker's launch without one exits 4, makes no branch, changes no status and puts the braid in its programme's line; `braid queue --take` passes over braids that need a place and says why. When a place is free, one PM is told, for one named braid. `shadow` and `off` behave as before, and nothing was switched on.

What changed:

- **The gate** (`src/pace/gate.ts`): a launch takes its place under the lock of `pace.json`, before the branch is made. The place is let go when the branch can't be made, or when no worker is counted within 20 minutes.
- **Who goes ahead without a free place:** every role but a worker, an item the count already shows, an item with a recorded worker or an open PR, and a launch with `--over-places`.
- **`braid queue --take`**: started braids first, then the line's order. A braid whose next step needs no place (an item of it has a worker, or only the final PR is left) is given out. `--take <number> --over-places` takes one the user asked for by name and tells the coordinator to launch with the same flag.
- **Turns** (`tick.ts`, `queuewake.ts`): the acting board offers a free place to one programme: started before new, then fewer places in use, then the longest wait. It is kept in `pace.json`, so a restarted board doesn't tell a PM twice. After 30 minutes the next programme is told.
- **When the places aren't known** (no acting board, no or an old count, a project that can't be read, an unreadable `pace.json`), the launch goes ahead and says so in one line.
- **The page:** the panel's line says what the mode does; the Queued lane says why nothing new starts, as in the mockup.
- **The log:** a row per refusal, start, take over the places and message.

Docs updated: `README.md`, `docs/cli.md` (a new section, Waiting for a place), `docs/board.md`, `docs/braids-format.md`, `docs/decisions.md` (D0135.6), the help in `src/cli.ts` and the usage lines. Checked and unchanged: `docs/getting-started.md`, `docs/autonomy.md`, `docs/development.md`, `docs/roadmap.md`, `docs/npm-distribution.md` (none names the pace's modes or a launch's exit codes).

Size: about 700 changed lines of source, page and docs and about 510 of tests, over the 350 expected and past twice that with the tests. The scope is the brief's; the growth is the turns, the take's "next step" check and the tests per role, mode and failure.

Decisions:

- A free place is kept 30 minutes for the programme that was told, and a launch of another programme is refused meanwhile (a started braid still goes before a new one), so the message stays true.
- A programme that took nothing isn't told again for the same braid until the places have filled up or 4 hours have passed.
- A relaunch goes ahead even when its place was let go meanwhile (its PR waited for the user), so the count may pass the limit for a while.
- The launch and the take leave out the braid's own finished items, because the count is up to 30 seconds old.

For later items:

- 0135/D (skill text): `braid launch --role worker` can exit 4 with the mode `on`: the coordinator ends its turn, the braid is in the line already and the PM's go wakes it. `--over-places` is only for a braid the user asked for by name. A PM is told `Queue: a place is free on …` and takes with `braid queue --take --programme <slug>`.
- 0135/K (one order): `turnsAfter` in `src/pace/gate.ts` is the one place that orders the waiting braids, and `next` in `pace.json` the braid the page names.

Needs the user: none

## Impact

- components: `braid launch` (exit 4, `--over-places`), `braid queue --take` (`--over-places`, started braids first with the mode `on`), `braid pace`, the board's tick, queue wake, limits panel and Queued lane. Searched with `git grep` for `launchCommand`, `queueCommand`, `paceTick`, `readPace(`, `queueWaker`, `PaceProviderView`: `launchCommand` is called by `src/cli.ts` only; `queueCommand` by `src/cli.ts` and `src/board/lane-moves.ts`, which never takes; `paceTick` and `queueWaker` by `src/commands/board.ts` only. The board's Wake steps get the project's name as a new optional field.
- data: `pace.json` gains `claims`, `turns` and `next` per provider, its version stays 1. Readers and writers: `src/pace/state.ts` and, through it, `tick.ts`, `refresh.ts`, `view.ts`, `gate.ts`, `src/commands/pace.ts`. The plan file's `queue:` line is written only through `editQueue`, as before, by `pmWaitCommand` (a refused launch) and the take; its format is unchanged. The decision log uses columns and kinds it already had, so no migration.
- upgrade: a `pace.json` without the new keys reads with none of them.
- docs: the files above.
- client communication: running coordinators and PMs need the words of 0135/D before the mode is turned on.

## Verified

- The worker gate passes: `braid gate` ran `npm run typecheck` (both TypeScript projects), exit 0, no errors. It runs no tests.
- The braids are valid: `braid check` printed `braids OK: 190 braids, 438 strands`.

## Assumed or not checked

- assumed: the new and changed tests pass (`test/pace-gate.test.ts`, `test/launch.test.ts`, `test/queue-take-wake.test.ts`, `test/board-pace-ui.test.ts`). No test has run: this computer runs none, by the PM's rule, so CI on the PR is their first run. The Completion boxes they prove stay open until it is green.
- not checked: the page in a browser; the test renders the Queued lane's line and compares the panel's words. No screenshots.
- not checked: a real board with the mode `on`; the machine's mode stays `shadow`.
