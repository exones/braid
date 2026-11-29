---
id: '0086/J'
title: "Quieter nudges and reminders"
status: To Do
labels: ["kind:story", "tier:M"]
dependencies: ['0086/C']
order: 35
---

## Goal

The board stops crying wolf. A coordinator that waits on a PR it watches (its CI running, or the PR handed over) is not idle and gets no idle nudge, and the hourly reminders for waits and requests to the PM come less often. Added to 0086 by the user on 2026-11-28, sent with the PM's Go: "no idle nudges while a coordinator waits on a PR it watches; fewer hourly reminders".

Expected size: about 200 lines in 6 files, tests included.

## Start here

- The parent brief `braids/0086-board-lanes-collapse-held-lane-hold-all/brief.md` and its log (the scope added on Go).
- `src/board/nudge.ts` (the nudge, its ten-minute clock in `.braid/broke.json`), the stall conditions in `src/board/model.ts` and `src/board/programme.ts`, `src/board/signals.ts` (`Nudge`, the clock keys).
- `src/board/remind.ts` and `src/board/waits.ts` (`reminderDue`, `remindable`, `missedEta`): "Gentle hourly reminder", at most hourly and not before the addressee's `braid eta`.
- What the board knows of a watched PR: an item's open PR and its checks (`src/board/github.ts`), the handover request (`review` kind), and whatever T3's thread snapshot says of a thread's linked or watched PR (`src/board/t3.ts`). 0086/C's `report.md`: the one reader of holds that the nudge and reminders use.
- `docs/board.md` "Nudges" and "Reminders".

## Change

- No idle nudge (and no stall) for a coordinator whose braid has an open item PR with checks still running, or an open handover of its own; it waits on something that will wake it. If T3's snapshot can tell that the thread watches a PR, use that too; say in `report.md` what the board can and can't see.
- Fewer reminders: after the first reminder, the gap between reminders for the same request grows (for example 1 h, then 3 h, then every 6 h), and an addressee's estimate still holds them off. Propose the cadence in your plan; the coordinator logs it.
- Tests: no nudge while a PR's checks run or a handover is open; a nudge once the PR has merged and nothing else is open; the reminder gaps grow; an estimate still holds a reminder off.

## Already decided

- The user agreed to both changes on 2026-11-28 (sent with the PM's Go).
- Holds are read through 0086/C's reader; a held braid gets no nudge and no reminder, as 0086/C makes sure.

## Out of scope

- The "Long turn" mark (0086/D). The wake itself (`src/board/wake.ts`).

## Completion

- [ ] A coordinator waiting on a PR it watches, or on its open handover, gets no idle nudge and reads not stalled, with tests
- [ ] Reminders for the same request come at growing gaps, with tests
- [ ] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
- [ ] The gate command from BRAID.md passes
- [ ] report.md written: what changed, why, validation, anything open
