---
id: '0086/J'
title: "Long turns, quieter nudges and pushes"
status: To Do
labels: ["kind:story", "tier:M", "ui", "ask:quality"]
dependencies: ['0086/C', '0086/D']
order: 45
---

## Goal

The board's alarms say what is true and reach the user the right way. A thread whose turn runs past 60 minutes, or past the runtime it declared for a long job, gets a "Long turn" mark in Needs You and one push. A coordinator waiting on a PR it watches is not idle and gets no idle nudge. Reminders come less often. Tapping a push opens it in the ntfy app, with a Board action and a Thread action under it. The user added this scope on 2026-11-28 and 2026-11-29, through the PM; 0086/A's approved mockups (frame 10) show the mark.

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
- **Pushes open in ntfy.** No push has a click link any more. Each braid push gets two ntfy view actions: "Board" (the board's Requests view) and "Thread" (the T3 thread, as `clickOf` builds it today). Pushes that have no thread get only Board. The board's session token never goes into a push. If Board needs an address, use the one the board prints without its token, and say in `report.md` how it opens.
- Tests: the mark at 60 minutes and its end; a declared run holds the mark off until its time, then it shows; one push per flagged turn; no nudge while a PR's checks run or a handover is open, and a nudge once nothing is open; the growing reminder gaps; every push has the two actions (or Board only), no click link and no token.

## Already decided

- Where 0086/A's page or report.md differ from the parent brief's "Already decided", the brief wins (review of #416): the report still calls Q8 and Q9 open (they are answered: 60 min for every thread plus declared long runs, one push, built in 0086/J); frame 10 draws 45/20 min and no push; frame 2 and its note show Working and To Do collapsed and Done open (the answer: only Needs You and To Review open); frames 1 to 3 and 5d draw Held left of Working (it goes right of Working); a held braid with a PR to merge is not drawn (it sits in Held with a mark, Q1).
- The user's answers: 60 minutes for every thread (thirsty-kettle-17lp); one push when a thread is first flagged (snowy-cactus-z8rz, B); declared long runs (2026-11-29); "no idle nudges while a coordinator waits on a PR it watches; fewer hourly reminders" (2026-11-28); purple-pencil-b8qo (A): open pushes in ntfy, with Board and Thread actions and no token.
- A Long turn only marks and pushes: no interrupt and no new buttons (0086/A).
- The lane order is Needs You, To Review, Working, Held, To Do, Done.
- Holds come from 0086/C's reader; a held braid gets no nudge, no reminder and no Long turn push.

## Out of scope

- Interrupting a long turn through T3 (0080). The wake itself (`src/board/wake.ts`).

## Completion

- [ ] A turn past 60 minutes, or past its declared runtime, shows a Long turn mark in Needs You with the thread and how long, and pushes once, with tests
- [ ] A long run can be declared, and it holds the mark off until its time, with a test
- [ ] A coordinator waiting on a PR it watches, or on its open handover, gets no idle nudge and reads not stalled; reminders come at growing gaps, with tests
- [ ] Every push opens in ntfy with Board and Thread actions (Board only when there is no thread), no click link and no token, with tests
- [ ] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
- [ ] The gate command from BRAID.md passes
- [ ] report.md written: what changed, why, validation, anything open
