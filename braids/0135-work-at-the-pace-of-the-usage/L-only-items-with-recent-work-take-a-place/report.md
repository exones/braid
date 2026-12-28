A started item now takes a place only while an agent or a check runs for it, or while a sign of its own work is under 24 hours old. Before, every open PR and every launched item still Working counted, however old, so on the live check 21 places read as taken and the first number of places was always the maximum.

- **The signs**, each the item's own: a launch or a run of its worker or reviewer, a commit on its branch, an event on its record, a log or checkpoint entry. All come from what the board reads already; there is no new request to GitHub, git or T3. Log files of items without another recent sign are read from disk or the local git objects.
- **Quiet items** are named in one line of the panel and of `braid pace` ("Quiet, holds no place (no work for 24 hours): …"), and in `--json` as `quiet`. They count again when launched or worked on.
- **A sign that can't be read** counts as taken, and a line says so ("Counted, but the last work on it couldn't be checked: …"). A time in the future (a clock set back) counts as recent.
- **A project T3 hasn't been fully asked about** (`T3.unasked`) isn't counted, so it sets no first number. The panel uses its existing words for a project that can't be read.
- **"Read again" and the header's refresh** clear the shared pace, so the next answer holds the new reading.

Signs left out, and what that misses:

- When a finished CI run ended: only a pending check counts, and the commit that started the run does. A rerun by hand on an old commit stops counting when it ends.
- After a restart of the board, a signed-in read doesn't know when a finished subagent last ran until T3 lists it or is asked about it again. An item launched over 24 hours ago, with no commit, event or log entry since, can then read quiet although its agent stopped under a day ago.
- Checkpoints that go to `braid-records` while a PR is handed over.

A number of places already stored from the old count is not reset; the rule corrects it.

Size: the brief expected about 250 lines in 8 files. The change is about 520 changed lines in 25 files, about twice that; roughly half of it is tests. The code part is about 220 lines, spread because the signs come from the branch, T3 and stale readers.

Docs checked. Updated: `docs/cli.md` (Pace), `docs/board.md` (The pace), `docs/braids-format.md` (`pace.json`), `docs/decisions.md` (D0135.7), the help text of `braid pace` (`src/cli.ts`). Unchanged, nothing untrue: `README.md`, `docs/getting-started.md`, `docs/autonomy.md`, `docs/development.md`, `docs/roadmap.md`, `docs/npm-distribution.md`.

Decisions: the PM, 2026-12-25 (spicy-banana-ck5p B): 24 hours, the signs, quiet items named apart, unreadable counts as taken. Mine: the time under a limit pause doesn't make an item quiet; the end of a finished CI run is no sign.

For later items: 0135/J (PR #810, read at c58ad26d) must change this so that launches and takes judge by the same count:

1. `src/pace/state.ts`: both branches add a `placeOf` helper. Keep one, the one here, which also reads `unchecked`; keep `quiet` in `ProviderState`, `NEW_PROVIDER` and `providerOf` beside `claims`, `turns` and `next`.
2. `src/pace/tick.ts`: `stepOf`'s returned state must hold `quiet` as well as `claims` and the turns; `countPlaces` returns `quiet` too; `COUNT_STALE_MS` moves to `gate.ts` as 0135/J has it. In `src/pace/taken.ts`, `workerProvider` stays exported: 0135/J's `nextStart` uses it, and here it is private.
3. `src/pace/taken.ts`, `nextStart`: it returns null (no place needed) when an open item is Working and in `launched`, however old the launch. A quiet item then passes a take without a place. It must treat a quiet item as one that needs a place: pass it the ids in the stored `quiet` of that project (all providers) and leave them out of `launched`. Its two callers build `launched` themselves: `nextOf` in `src/board/queuewake.ts` and `placeCheck` in `src/commands/queue.ts`.
4. `src/commands/launch.ts`: a relaunch passes `goes: "relaunch"` to `claimPlace`, which goes ahead with no place free. An open PR sets it too, not only a recorded worker, so a quiet item with an open PR also needs a place. That is right for an item in `taken`; for one in `quiet` it must pass null, so it waits for a free place like a new one. If a quiet item should be let through anyway, that is a decision to record.
5. `src/pace/gate.ts`: `judge`, `takenNow` and `turnsAfter` read the stored `taken`, so they follow this count with no change. A quiet item isn't in `taken`, so `has` is no longer the answer for it, which is right.
6. Not closed by a launch check: a message to a quiet item's thread starts it without `braid launch`, and it takes a place at the next count.
7. Tests: `takenIn` now takes the launch records, the time and a log reader instead of the set of launched ids, and `good.sig.lifecycle`.
8. The decision here is D0135.7, because 0135/J already uses D0135.6.

Needs the user: none

## Impact

- data: `~/.braid/pace.json` keeps version 1 and gets, per provider, the key `quiet` (a list of project and id), and `unchecked: true` on an item in `taken` whose last work couldn't be read. A file without them loads with none; the code before ignores both keys.
- components: `braid pace` and its `--json` (`quiet`, `unchecked`), the board's limits panel (one or two added lines), and the count behind the number of places. `takenIn` and `countPlaces` are used only by the pace's tick (`rg -n "takenIn|countPlaces" src`; the `takenIn` in `src/braids/gitbranch.ts` is another name). `lastActivity` keeps its result; its parts are now shared.
- docs: the pace in `docs/cli.md` and `docs/board.md`, `pace.json` in `docs/braids-format.md`, D0135.7.

## Verified

- The worker gate passes: `braid gate` ran `npm run typecheck` (the CLI with its tests, and the page), exit 0, no errors. It runs no tests.
- The tests of the five boxes they prove pass on Linux: [CI run 51806945049](https://github.com/exones/braid/actions/runs/51806945049) on fc61728a, looked up by name in the logs of both Linux jobs (Ubuntu, and Ubuntu with Node 24). Each job: 3157 tests, 3150 passed, 6 skipped, 1 failed. The one failure is `every test file imports the pin first`, for the new `test/board-pace-read.test.ts`; its import is fixed since.

## Assumed or not checked

- not checked: the tests on Windows (that job of the run above was still running), and the fixed test file on any system. CI on the PR's final head is the proof for both; nothing merges without it. No test was run on this computer (the PM's rule).
- not checked: that the new tests fail on the code of 6b20884d, which the proofs of the first and the fifth box also ask for. inferred from the code: that count has no time limit, no `quiet`, and `sharedPace` was cleared only by a refresh.
- not checked: the panel's new line in a browser, and the count on the real projects (the running board is not to be touched); for the live check.
- not covered: on a signed-in board, a worker or reviewer that has just finished without a later commit, event or log entry can read as quiet until T3 lists its thread again.
- assumed: T3 changes a thread's `updatedAt` mainly with its runs. If something else changes it (a rename, say), an item keeps its place up to a day longer.
