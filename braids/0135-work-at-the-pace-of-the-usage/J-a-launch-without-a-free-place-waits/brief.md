---
id: '0135/J'
title: "A launch without a free place waits"
status: Planned
labels: ["kind:story", "tier:L"]
dependencies: ['0135/C']
order: 35
---

## Goal

With `braid pace on`, a new story or strand starts only when a place is free. Without one, the launch and the take say why, start nothing, and the braid waits in its programme's line until a place is free. Reviews, fix rounds, coordinators, PMs and anything already running never wait.

Expected size: about 350 lines in 9 files.

## Start here

- 0135/C's report: how the places and the taken ones are counted and stored.
- `src/commands/launch.ts` (the order of its checks and its exit codes), `src/commands/queue.ts` (`takeFirst`, `takeNamed`, `lineRefusal`), `src/board/queuewake.ts` (the PM's `Queue:` message), `src/commands/wait.ts` (`--for pm`: back in the line).
- `mockups/pace-panel.html` of 0135/C, parts 6 and 7: the approved words.

## Change

- `braid launch <id> --role worker`, mode `on`, for an item that has no place yet: with no free place, launch nothing, change no status and make no branch, print the refusal as in the mockup with the places taken, and put the braid back in its programme's line (`braid wait --for pm` does this today). An exit code of its own, listed in the help. After the limits check (exit 3) and the holds.
- An item that already has its place (a relaunch, a second worker on the same item) goes ahead. So does every other role.
- Two launches at the same moment never both take the last place: the place is taken under `pace.json`'s lock, and let go again when no child thread is recorded within 20 minutes.
- `braid queue --take`: with no free place it takes nothing, says why, and leaves the line as it is. A braid whose next step needs no place (its PR waits, a final PR) is still given out. `--take <number>` and a launch the user asked for by name can go ahead with a flag that says so, and the log names it.
- Who gets a free place: a started braid before a new one, then the line's order. Between programmes: the one with fewer places in use, then the one that waited longest.
- `src/board/queuewake.ts`: while no place is free, no message says a slot is free. When one is, the PM of the programme whose turn it is gets one `Queue:` message naming the braid. Only one programme is told per free place; if it takes nothing within 30 minutes, the next one is told.
- A started braid refused at a launch reads as waiting in the line, never as held or as an error; its coordinator is woken by the PM's go as today.
- The Queued lane's line as in the mockup. The panel's "Only measuring" line shows only while the mode isn't `on`; `modeWords`, `docs/cli.md` and the help say what `on` does.
- No acting board, no count or an unreadable `pace.json`: the launch goes ahead and says so in one line. An old reading: the places stay, so the check still holds.
- Log: one row for each refusal, start and message.
- Shared: `braid launch` and `braid queue --take`, used by every coordinator and PM; the plan file's line.
- Added 2026-12-25, after the live check of #808: this branch takes in 0135/L, whose rule of what takes a place wins. A quiet item (no agent and no sign of work for 24 hours) needs a free place when it is launched again or is its braid's next step, whether it has a worker record or an open PR.

## Already decided

- The user, 2026-12-25 (sleepy-tiger-qfi2 A): the next strand of a running braid waits for a place too; this replaces the decision of 2026-12-24 that only new braids wait. No separate queue of launches.
- The machine's mode stays `shadow` until the user turns it on.
- The programme's `limit` stays the cap on braids at once.

## Out of scope

- One order over Working and Queued, dragging (0135/K). Stopping, pausing or holding running agents. A maximum wait and a ranked list of programmes.

## Completion

- [x] With `on` and no free place, a worker launch of a new item starts nothing, leaves no branch or status behind, and its braid is in the line
  Proof: command tests that compare the repository, the plan file and `pace.json` before and after; they fail without the check.
- [x] Reviews, fix rounds, relaunches of an item that has its place, and other roles never wait
  Proof: launch tests per role with every place taken: exit 0 and today's output.
- [x] `braid queue --take` takes nothing without a free place and says why; in `shadow` and `off` everything is as today
  Proof: command tests per mode.
- [x] Two launches at once take one last place once
  Proof: a test with two processes.
- [x] A free place goes to a started braid first and to the programme with fewer places in use, and exactly one PM is told
  Proof: board tick tests with a fake T3 and two programmes, over a restart of the board too.
- [x] Without a board, a count or a readable file, launches go ahead and say so
  Proof: one test each.
- [ ] A quiet item waits for a free place at its launch and at `braid queue --take`, and goes with one; an item worked on in the last 24 hours goes without; `shadow` and `off` stay as before
  Proof: launch, take and queue-wake tests with a worker's record and with an open PR; CI on both systems.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section; the CI runs on both systems for the tests.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.

Failure modes the tests cover (tier L): a deadlock where every place is held by items waiting for each other or for a refused strand; a place never let go (closed PR, dropped item, lost thread); a refusal after the branch was made; a PM told again and again; a mode change while a braid waits; a held braid started by a free place.

## Plan

1. `src/pace/state.ts`: three keys per provider in `pace.json` (version stays 1; a file without them reads as before): `claims` (a place a launch took, until the count shows the item or 20 minutes pass), `turns` (whose turn a free place is, and whether its PM was told), `next` (who comes next, for the page).
2. `src/pace/gate.ts` (new): the answer to "is a place free for this item" (`off`, `unknown`, `has`, `free`, `none`), the claim under `pace.json`'s lock, the turns, the refusal's words. `tick.ts` keeps claims and turns at each count.
3. `launch.ts`: the claim after the holds, the limits and the reads, before the branch; exit 4 and the braid back in its line; `--over-places`; the claim let go when the branch fails.
4. `queue.ts`: `--take` asks the same question for the item the braid would start next (`nextStart` in `taken.ts`), started braids first; `--take <n> --over-places`.
5. `queuewake.ts`: who waits (`waitersOf`) for the tick; the message of a turn instead of "a slot is free".
6. The log's new rows, `braid pace`, the panel's line, the Queued lane's line, the demo, help and docs.
7. Tests: the gate and the tick, two processes, launch and take per mode, the wake over a restart, the page's words. CI runs them; here only the type check.
