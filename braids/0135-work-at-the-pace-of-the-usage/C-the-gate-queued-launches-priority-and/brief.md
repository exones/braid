---
id: '0135/C'
title: "The gate: one braid order, nothing new over pace"
status: Planned
labels: ["kind:story", "tier:L", "ui"]
dependencies: ['0135/A', '0135/B']
order: 30
---

## Goal

With `braid pace on`, braid starts no new braid while usage is over pace, and says why; braids in Working go on to their end. Each programme has one priority order over Working and Queued: a braid keeps its place when it is taken from the line, and the user drags it in either lane. The pace panel says in plain words what braid does or would do.

Expected size: about 700 lines in 14 files.

## Start here

- `braids/0135-work-at-the-pace-of-the-usage/brief.md`: "Amended by the user, 2026-12-24", which wins over the older decisions.
- `src/commands/queue.ts` (`takeFirst`, `takeNamed`, `startableWhy`): the one place where a braid leaves the line, so the one gate.
- `src/braids/plan.ts` (`QueueEntry`, `setQueue`) and `src/braids/planqueue.ts`: the line in the plan file. Today a take removes the entry, so the place is lost.
- `src/board/queuewake.ts` (the PM's `Queue:` message), `src/board/lane-moves.ts` (Queue, Order, Back to the queue), `src/board/model.ts` (the lanes).
- `src/pace/` (`read.ts`, `view.ts`, `launch.ts`), `src/board/pace-view.ts` (the panel's words), `docs/design/board-mockups/pace-*.html`.

## Change

Mockups first (`ui`): the Working lane with places and dragging, a line that waits for the pace, and the panel's new words in `shadow`, `on` and `off`, desktop and phone, on realistic data. Then stop: the user approves them before the board part is built.

**The order**
- `src/braids/plan.ts`, `planqueue.ts`: a taken braid stays in the programme's list, marked as taken, so one list holds the order of both lanes. The worker confirms the form after listing every reader of `queue`; each reader that means "the line" must leave taken braids out (the take, the wake, `lineOf`, `lineRefusal`, the counts, the board's places).
- Back to the queue (the board, `braid queue <n>`, `braid wait <n> --for pm`) without `--at` clears the mark: the braid is Queued at the place it kept. A Done or Dropped braid leaves the list at the next write.
- A started braid not in the list (plans written before this change) shows after the listed ones, oldest start first; nothing is rewritten until someone moves it.
- `src/board/`: Working sorted by this order within a programme, with the place on the card, draggable as Queued is; `braid queue` lists both parts and `--order` takes both. A drag changes the order only: it never starts, stops or queues a braid.

**The gate**
- `braid queue --take`, mode `on`, over pace: takes nothing, prints one line, for example `over pace on <provider>: 58% of the week's budget used, 48% of the week gone; nothing new starts until usage is back on pace`, and leaves the line as it is. It covers Planned braids and started ones that went back to the line. `shadow`: takes as today and prints and logs what it would have done. `off`: as today.
- Over pace means the band `over` or `considerably-over` of the provider that runs the braid's workers (`BRAID.md` `models.worker`, for its next item's tier and kind). No other provider counts: a reviewer's provider over pace never stops a start. No fresh reading, no measured window or an unreadable `pace.json`: not over pace, and the take says so.
- `braid queue --take <number>` (a braid the user or the PM names) goes ahead over pace, with a line saying so. `braid launch` and the board's Start are not gated.
- `src/board/queuewake.ts`: over pace (mode `on`) no `Queue:` message says that a slot is free. When the pace comes back, the PM's thread gets one `Queue:` message if the line has a startable braid and the programme a free slot; without it an idle PM would never take again.
- The decision log (`pace_decisions`): one row per take held back or, in `shadow`, that would have been, with the numbers behind it; no new column unless one is needed.

**The launch queue is not built**
- `braid launch` prints no pace line. Its log rows, the slot moves and the reservations stay as they are, unseen, as evidence for a later worker cap.
- Remove what 0135/B drew for launches waiting for a slot (the cards "Waiting for a slot", "Nth in line", the pill "N launches waiting for a slot", their demo data) from the board, its docs and mockups.

**The panel's words** (leftovers 2026-12-23-7mc9 and -j47u)
- What is running, in one line that adds up with the agents listed above it, for example "Working now: 3 workers, 2 reviewers, 4 coordinators, 1 PM", counting only agents working at this moment. No "allowed" number and no slot squares: nothing limits agents.
- What it means for you: "Under pace: new braids can start", "Over pace: no new braid starts until usage is back on pace; running braids finish", and in `shadow` "Only measuring: nothing waits today".
- No "shadow", "sets the pace", "points under", "granted" or "slot" on the page; `braid pace` and the page use the same words. The command keeps `off|shadow|on` and explains each.
- `modeWords` for `on` says what `on` now does, here and in `docs/design/board-mockups/pace-modes.html`; remove "For now `on` behaves as `shadow`" from `docs/cli.md`.
- Shared: the plan file's `queue:` list, read by every programme's board and PM; `braid queue --take`, run by every PM.

## Already decided

- The user, 2026-12-24 (brown-camel-rgqx A): one order for Working and Queued; over pace nothing new starts; running braids finish; the user or the PM can send a braid back to the queue by hand.
- The PM, 2026-12-24 (bright-monkey-kbn5 A): launches of a started braid never wait; no launch queue, reservations or wake messages for launches. A started braid that went back to the queue waits in the line like a new one. The pause at the provider's limit stays the safety net.
- The order is per programme, as the line is. The programme's `limit` stays the cap on braids at once.
- A stop at `over` and a start again at on pace, with no further damping: the programme's `limit` bounds a burst.

## Out of scope

- Moving the lowest braid back to the queue by itself, and a cap on workers: later, only if the measurements show the need.
- A ranked list of programmes, aging and a maximum wait: they ordered the launch queue.
- Skill changes (0135/D). Stopping or holding a running agent; any write to holds.

## Completion

- [ ] Over pace with the mode `on`, `braid queue --take` takes nothing and says why, for a Planned braid and for a started one in the line; under pace, on pace, in `shadow` and `off` it takes as today
  Proof: command tests per mode and band, with the plan file unchanged when nothing is taken; they fail without the gate.
- [ ] Only the workers' provider decides, and an unknown pace never blocks
  Proof: tests with the reviewers' provider far over and the workers' under (takes), a stale reading, no window and an unreadable `pace.json` (takes, and says so).
- [ ] A worker or reviewer launch of a started braid never waits
  Proof: launch tests far over pace with the mode `on`: normal output, exit 0, no pace line.
- [ ] A braid keeps its place when it is taken and gets it back when it returns to the queue; a drag in either lane changes only the order
  Proof: plan tests (take, back, `--order`, Done leaves), one test per reader of the line showing that a taken braid is not in it, and a plan file from before this change loading unchanged.
- [ ] When the pace comes back, the PM of a programme with a startable line and a free slot gets one message, and none while over pace
  Proof: board tick tests with a fake T3: over, back, once; the full programme and the empty line send nothing.
- [ ] The page matches the approved mockups and the panel's words are plain
  Proof: the user's approval, screenshots on desktop and phone, and a test that the old words are gone from the page.
- [ ] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [ ] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section; the CI runs on both systems for the tests.
- [ ] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.

Failure modes the tests cover (tier L): a taken braid counted as in the line, so its worker launches are refused (`lineRefusal`); two writers of the plan file at once (a drag during a take: neither change lost); a braid taken but never started; the board restarted while over pace; a mode change while the line waits; a rise in usage between two readings (the take acts on the last fresh one).
