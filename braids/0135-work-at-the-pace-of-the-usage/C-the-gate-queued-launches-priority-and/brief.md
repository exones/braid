---
id: '0135/C'
title: "Speed, forecast and places"
status: Planned
labels: ["kind:story", "tier:L", "ui"]
dependencies: ['0135/A', '0135/B']
order: 30
---

## Goal

braid measures how fast the week's usage is really spent, forecasts where it stands at the reset, and derives from that one number: how many places (stories or strands worked on at once) fit. The panel and `braid pace` show the speed, the forecast and the places in plain words. This strand only measures and shows; nothing waits yet (0135/J).

Expected size: about 700 lines in 14 files, a good part of it replacing 0135/A's slots.

## Start here

- `plan-change-2026-12-25.md` in the braid's folder: the approved plan and why. `mockups/pace-panel.html` here: the approved panel.
- `src/pace/`: `tick.ts` (the acting board's step), `controller.ts` and `window.ts` (slots, gap and bands, replaced here), `state.ts` (`pace.json`), `view.ts`, `log.ts`, `launch.ts`; `src/commands/pace.ts`; `src/board/pace-view.ts`, `web/src/Pace.tsx`, `src/board/demo-pace.ts`.
- `src/trace/db.ts`: the `limits` table (readings over time, only with tracing on) and `pace_decisions`.
- `src/board/model.ts`: how the board already knows an item's worker, PR and waits; the places come from the same facts.

## Change

**The speed.** From the window's `usedPercent` only, since the last change of places or the reset, whichever is later; at least 4 hours of readings, at most the last 24. Never from tokens or prices.
- Readings are whole percents, so use the times at which the value stepped: a step lies between the last reading with the old value (`lo`) and the first with the new one (`hi`). With two steps or more, from the first `f` to the last `l`, `n` points apart: lowest `n / (l.hi − f.lo)`, highest `n / (l.lo − f.hi)`. Neither end may be above `(n + 1) / (now − f.hi)`, so a stop in the work shows before the next step. With fewer steps: the points counted, one either way, over the measured time, never below 0.
- Keep what this needs in `pace.json`, so it works with tracing off and after a restart of the board. A drop with the same reset (`reading-drop`) or a new window starts the measuring again; the places stay.

**The forecast.** Used now + speed × hours to the reset, for both ends; when the aim is passed before the reset, also the two times at which it is reached.

**The rule** (pure, in place of the slot controller), for the long window of the provider that runs the workers:

| The forecast at the reset | Places |
| --- | --- |
| The whole range above the aim | one fewer |
| The middle under aim − room, the whole range under the aim, and every place taken for more than half of the measured time | one more |
| Anything else, however long | no change |

- At least `hours` (4) between two changes; from `min` (1) to `max` (4) places. A reset, a restart of the board or a limit pause keeps the number. No fresh reading, or no count of places: no change. A count taken before every project's first good T3 snapshot after a board start doesn't count.
- First start, with no number yet: the places taken then, within `min` and `max`.
- Settings of `braid pace set`: `aim` 95 (percent used), `room` 5, `hours` 4, `min` 1, `max` 4, `pace-stale`. The aim in force is never closer than 3 points to the pause's threshold (a pause at 10% left gives 87), and the output says so. Today's `aim` in `pace.json` means points below the threshold: write the new settings under new keys and never read an old 5 as 5%.
- Providers that run no workers, and windows shorter than a day, show speed and forecast and change no places; the pause at the limit stays their safety net.

**A place taken** is a story or strand from its first worker's launch until its PR is merged, closed or waits only for the user; its reviews, fix rounds and CI use the same place. Coordinators, PMs, researchers and checkers take none. Counted over every project the acting board serves, by project and id, never one place twice. An item on hold, dropped or back in the line takes none. A project that can't be read: say the count may be low, and change nothing.

**A fresh reading.** When the reading of a provider the pace uses is older than 15 minutes, the acting board asks T3 on this machine for a new one: the websocket request `server.refreshProviders` with `{ instanceId, limitsOnly: true }`, signed in with a token from T3's own CLI, `auth session issue --scope orchestration:read --ttl 5m --token-only`.
- Only a T3 at a loopback address. One request at a time per provider, 45 seconds at most, never blocking a refresh of the board; after a failure the next try is 15 minutes later. The panel says when it asked and that it got no answer.
- The token lives in memory only: never printed, logged, stored, put in an error or on a command line. No other call is made with it. Off with `braid pace off`, and with a setting of its own.
- "Read again" in the panel does the same at once, through the board's own checked requests like its other actions, at most once a minute.

**The panel, `braid pace` and the log**
- The panel as in the approved mockups, with one change of words: where mockup 2 says "Used up 25 to 39 hours before the reset", say "95% reached 25 to 39 hours before the reset". Since nothing waits yet, the panel says so in one line: "Only measuring: nothing waits today". Mockup part 6 (the Queued lane) and the refused launch in part 7 are 0135/J's.
- The header chip follows the forecast, not the gap. Gone from the page and from `braid pace`: gap, band, slots, "shadow", reservations, launches "waiting for a slot" (cards, pill, demo data) and the would-be verdicts.
- The last changes and why, from the decision log; a braid's title is looked up by project and number, and another project is named.
- `braid launch` prints no pace line, writes no reservation and no `granted` or `would-queue` row. Old rows stay readable. `pace_decisions` gets a row for each change of places and each reading asked for; a new column only by an added migration.
- `braid pace --json`: the new fields in place of the old; report.md lists them (a PM's script reads them).
- Small fixes in the same files: on a phone the limits panel no longer scrolls sideways for a provider without a cache file; the misplaced doc comment at `keyedWarn` in `src/commands/board.ts`, and a test that the board passes `paceWarn` to `paceTick`.
- Shared: `~/.braid/pace.json`, the trace database, `braid launch` (every coordinator and PM), the limits panel.

## Already decided

- The user, 2026-12-24: the only question is whether the usage lasts until the reset at the present speed; the week should end close to 95%; long on pace changes nothing, and coming down to the pace is no reason to raise; no token counts in the speed; the simplest method first.
- The user, 2026-12-25 (sleepy-tiger-qfi2 A): this plan, the panel as in the mockups (so no new mockup round here), and braid asking T3 itself with the read-only sign-in of 5 minutes.
- Nothing finer than whole percents exists: T3's cache has none, and Claude's streamed value has two decimals at most (1,874 values).
- The PM's hand experiment runs on until the user turns braid's own rule on. Its files are the PM's.

## Plan

1. `src/pace/speed.ts` (in place of `window.ts`), pure: a window's readings kept as runs of one whole percent (`[used, first seen, last seen]`, at most 101), the speed as a range from them, the forecast, the times the aim is reached.
2. `src/pace/places.ts` (in place of `controller.ts`), pure: the rule, and the count of the places taken from one project's snapshot.
3. `src/pace/state.ts`: `pace.json` with the new settings under new keys (`aimUsed`, `room`, `hours`, `min`, `max`, `refresh`), per provider the places, the last change, what takes them, the runs and the last asking.
4. `src/pace/refresh.ts`: the one call to T3 for a fresh reading; the acting board starts it from `tick.ts`, "Read again" from the board's action `pace-read`.
5. `src/trace/db.ts` migration 4 (columns only), `log.ts`; `launch.ts` goes, with everything on the page that waited for a slot.
6. `view.ts`, `board/pace-view.ts`, `web/src/Pace.tsx`, `Limits.tsx`, `demo-pace.ts`, `commands/pace.ts` as in the approved mockups.
7. Tests (worked numbers, the rule, the places, a fake T3, the board, the page), docs, screenshots of the demo.

## Out of scope

- Anything waiting or refused (0135/J). The order of the lanes and the Working count (0135/K). Skills (0135/D).
- Changing the pause at the limit, `limits.json` or its thresholds. Tokens, prices, a replay tool.

## Completion

- [ ] Speed and forecast come from the step times, as a range, and match hand-worked cases
  Proof: unit tests with worked numbers: two steps and more, one, none, a stop after the last step, a reset, a drop, a gap of 6 hours without readings; the token tables are not read by this code.
- [ ] The rule changes places only as in the table
  Proof: tests per row and per limit: exactly at 95 and 90, less than 4 hours, places standing free, `min` and `max`, a stale reading, a reset, a restart with the count still 0, a limit pause.
- [ ] A place is one story or strand, whatever agents work on it, over all served projects
  Proof: tests: a worker and its reviewer (1), CI running with no agent (1), a PR waiting only for the user (0), the same number in two projects (2), a held item and one back in the line (0).
- [ ] The board refreshes an old reading by itself with the read-only sign-in, and the token appears nowhere
  Proof: tests against a fake T3: success, refusal, no answer, a non-loopback address (no request); the token string is in no output, log row, error or file. Trying it on the real T3 is the PM's live check, not the worker's.
- [ ] The panel matches the approved mockups with the wording above, and `braid pace` says the same
  Proof: screenshots of the five states from the demo, desktop and 390 px; a test that the old words are gone from the page and the command.
- [ ] A `pace.json` written by today's version loads with its mode, and its old `aim` is not misread
  Proof: a test with a real old file's content; the file is not rewritten when it can't be read.
- [ ] Launches print nothing about the pace and never wait
  Proof: launch tests with the mode `on` and no free place.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section; the CI runs on both systems for the tests.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.

Failure modes the tests cover (tier L): a board restart that lowers the places; two boards of which only one holds the lease; the token in an error text; T3 answering after the time limit; a refresh that makes a board tick slow; the clock or the reset moving back; `pace.json` unreadable or being written by another process; a project missing from the disk.
