---
id: '0086/J'
title: "Long turns, quieter nudges and pushes"
status: To Do
labels: ["kind:story", "tier:M", "ui", "ask:quality"]
dependencies: ['0086/C', '0086/D']
order: 45
---

## Goal

The board's alarms say what is true and reach the user the right way. A thread whose turn runs past 60 minutes, or past the runtime it declared for a long job, gets a "Long turn" mark in Needs You and one push. A coordinator waiting on a PR it watches is not idle and gets no idle nudge. Reminders come less often. Tapping a push opens it in the ntfy app, with a Thread action under it. The user added this scope on 2026-11-28 and 2026-11-29, through the PM; 0086/A's approved mockups (frame 10) show the mark.

Expected size: about 450 lines in 12 files, tests included.

## Start here

- The parent brief `braids/0086-board-lanes-collapse-held-lane-hold-all/brief.md`, "Already decided": the user's answers on the mockups (Q8 thirsty-kettle-17lp, Q9 snowy-cactus-z8rz), declared long runs, purple-pencil-b8qo (the push actions), and the lane order.
- `braids/0086-board-lanes-collapse-held-lane-hold-all/A-mockups-lanes-holds-programmes-and-what/mockups.html` frame 10 and its `report.md` (its note: the board's T3 read gives no turn start time today, so the build must read it from T3 or measure it from the first refresh that saw the thread running).
- 0086/D's `report.md`: the lanes as built.
- `src/board/t3.ts` (the T3 snapshot: thread states, `running`), `src/board/model.ts` (the Needs You reasons and the card's need), `src/board/signals.ts` and `.braid/broke.json` (the alarm clock the stall uses), `src/board/nudge.ts`, `src/board/remind.ts`, `src/board/waits.ts` (`reminderDue`, `missedEta`), `src/board/github.ts` (an item's PR and checks).
- `src/notify/message.ts` (each push: `click`, `withBoard`, `clickOf` builds a `t3code:` link), `src/notify/sender.ts` and `src/notify/notifier.ts` (how a push goes to ntfy), `src/board/address.ts` (the board's address and token).
- `docs/board.md` "Nudges", "Reminders" and the pushes section.

## Change

- **Long turn.** A thread whose current turn has run for 60 minutes (any role) is flagged: the card goes to Needs You with a "Long turn" line naming the thread, how long it has run and its link, as frame 10 shows; the mark goes when the turn ends. One push the first time a thread is flagged for that turn (kept in the alarm clock, so a later turn pushes again). Say in `report.md` where the turn's start time comes from.
- **Declared long runs.** A thread starting a long job declares its expected runtime plus a margin, for example `braid long <id> 3h "<what>" --thread <id>`, or a flag on its record (your plan names it). Until that time the mark stays off for that thread. Past it, the mark shows as usual. A declaration ends with the turn.
- **No idle nudge while waiting on a PR.** A coordinator whose braid has an open item PR with checks still running, or an open handover of its own, gets no idle nudge and doesn't read as stalled. If T3's snapshot tells that the thread watches a PR, use that too; say in `report.md` what the board can and can't see.
- **Fewer reminders.** After the first reminder, the gap for the same request grows (for example 1 h, then 3 h, then every 6 h); an addressee's estimate still holds reminders off. Propose the cadence in your plan; the coordinator logs it.
- **Pushes open in ntfy.** No push has a click link any more. A push with a thread gets one ntfy view action, "Thread" (the T3 thread, as `clickOf` builds it today); a push without one gets no action. No Board action, no board address and no session token goes into any push (the user, grumpy-cactus-095h, C, in place of the Board action of purple-pencil-b8qo).
- Tests: the mark at 60 minutes and its end; a declared run holds the mark off until its time, then it shows; one push per flagged turn; no nudge while a PR's checks run or a handover is open, and a nudge once nothing is open; the growing reminder gaps; every push has the Thread action or none, no click link, no board address and no token.

## Already decided

- Where 0086/A's page or report.md differ from the parent brief's "Already decided", the brief wins (review of #416): the report still calls Q8 and Q9 open (they are answered: 60 min for every thread plus declared long runs, one push, built in 0086/J); frame 10 draws 45/20 min and no push; frame 2 and its note show Working and To Do collapsed and Done open (the answer: only Needs You and To Review open); frames 1 to 3 and 5d draw Held left of Working (it goes right of Working); a held braid with a PR to merge is not drawn (it sits in Held with a mark, Q1).
- The user's answers: 60 minutes for every thread (thirsty-kettle-17lp); one push when a thread is first flagged (snowy-cactus-z8rz, B); declared long runs (2026-11-29); "no idle nudges while a coordinator waits on a PR it watches; fewer hourly reminders" (2026-11-28); purple-pencil-b8qo (A): open pushes in ntfy, with Board and Thread actions and no token.
- The user, grumpy-cactus-095h (C), sent by the coordinator: "No Board button". It replaces the Board action of purple-pencil-b8qo.
- A Long turn only marks and pushes: no interrupt and no new buttons (0086/A).
- The lane order is Needs You, To Review, Working, Held, To Do, Done.
- Holds come from 0086/C's reader; a held braid gets no nudge, no reminder and no Long turn push.

## Out of scope

- Interrupting a long turn through T3 (0080). The wake itself (`src/board/wake.ts`).

## Plan

**Turn.** A thread is on a turn while T3 names an active run (`activeRunId`, from `thread show` or the MCP read); a thread that only waits on background work between turns has none. Its start is the run's `startedAt` (MCP read only), else the first refresh that saw that run (`<thread> turn` in `.braid/broke.json`). A turn is long at 60 minutes. Threads: a braid's coordinator, its items' workers and recorded reviewers and researchers, and a programme's PM.

**Declared runs.** `braid long <id|pm/slug> <duration|time> ["<what>"] --thread <id>` writes `.braid/long-runs.json` with the thread's active run, read from T3 (refused when T3 shows no turn under way). A declaration only postpones: the turn is flagged at the later of 60 minutes and the declared time, and a new turn ignores it.

**Mark.** `Need` kind `long turn`, handled like a pause alarm: a need already in Needs You keeps its headline with the long turn under it; anything else gives way (a handover stays in `asks`, so Merge stays). Cards also carry their long turns, which the pushes and the Details-off icon read.

Lane and mark by state (a test walks this table; "long" is a turn of 60 minutes or more):

| # | Shape | Who is on the turn | Open | Held | Lane | Need headline | Long turn mark |
| - | ----- | ------------------ | ---- | ---- | ---- | ------------- | -------------- |
| 1 | story | worker, short | nothing | no | Working | none | no |
| 2 | story | worker, long | nothing | no | Needs You | long turn | yes |
| 3 | story | coordinator, long | nothing | no | Needs You | long turn | yes |
| 4 | story | worker, long | question | no | Needs You | question, long turn under | yes |
| 5 | story | worker, long | handover | no | Needs You | long turn (Merge stays) | yes |
| 6 | story | worker, long | question and handover | no | Needs You | question, long turn under | yes |
| 7 | story | worker, long | request with the PM | no | Needs You | long turn (PM line stays) | yes |
| 8 | story | worker, long, agent question pending | agent question | no | Needs You | question | no (it waits on the user) |
| 9 | story | worker, long | nothing | hold | Held | none | no |
| 10 | story | worker, long | handover | hold | Held | handover | no |
| 11 | story | worker, long | nothing | weekly limit pause | Needs You | limit | no |
| 12 | story, Done | coordinator, long | nothing | no | Done | none | no |
| 13 | goal | strand worker, long | nothing | no | Needs You | long turn (of the strand) | yes |
| 14 | goal | coordinator, long | nothing | no | Needs You | long turn | yes |
| 15 | goal | coordinator, long | strand handover | no | Needs You | long turn | yes |
| 16 | goal | coordinator, long | nothing | hold | Held | none | no |
| 17 | wrap-up | coordinator, long | nothing | no | Needs You | long turn | yes |
| 18 | wrap-up | coordinator, long | final handover | no | Needs You | long turn (Merge stays) | yes |
| 19 | wrap-up | reviewer, long | final handover and question | no | Needs You | question, long turn under | yes |
| 20 | story | worker, long, declared ahead | nothing | no | Working | none | no |
| 21 | story | worker, long, declared time passed | nothing | no | Needs You | long turn | yes |
| 22 | story | worker, long, declared for an earlier turn | nothing | no | Needs You | long turn | yes |
| 23 | goal | coordinator, long | strand question | no | Needs You | question, long turn under | yes |
| 24 | goal | strand A worker, long | strand B question | no | Needs You | question, long turn under | yes |
| 25 | goal | coordinator, long | strand agent question | no | Needs You | question, long turn under | yes |
| 26 | goal | strand A worker, long | strand B agent question | no | Needs You | question, long turn under | yes |
| 27 | Done braid, a strand not Done | strand worker, long | nothing | no | Done | none | no |
| 28 | goal | coordinator, long | question on a Done strand | no | Needs You | question, long turn under | yes |

On a goal card a long turn ranks below every other need of Needs You, its own or a strand's, and below a question left open on a Done strand.

**Waiting on a PR.** Braid-wide: while an item PR or planning PR of the braid has checks running, or a coordinator's review request of it is open, no stall clock of the braid runs (no nudge, not Stalled). Pause alarms and broken waits are as before. A thread watching a PR already counts as running (T3 gives it a pending background task), so it is not nudged.

**Reminders.** Proposed cadence: the first 1 h after the request opened, the second 3 h after the first, then every 6 h. An estimate holds them off as before, and a new estimate restarts the gaps.

**Pushes.** No `click`. The sender adds one ntfy view action, Thread, where the push has a thread, and none otherwise (a body without a thread ends with "Open the board", as before). No board address. The Long turn push is keyed by thread and run, and kept a week so it is sent once.

## Completion

- [x] A turn past 60 minutes, or past its declared runtime, shows a Long turn mark in Needs You with the thread and how long, and pushes once, with tests
- [x] A long run can be declared, and it holds the mark off until its time, with a test
- [x] A coordinator waiting on a PR it watches, or on its open handover, gets no idle nudge and reads not stalled; reminders come at growing gaps, with tests
- [x] Every push opens in ntfy with a Thread action where there is a thread (none otherwise), no click link, no board address and no token, with tests
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
- [x] The gate command from BRAID.md passes
- [x] report.md written: what changed, why, validation, anything open
