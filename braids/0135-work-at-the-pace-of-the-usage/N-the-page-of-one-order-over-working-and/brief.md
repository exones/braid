---
id: '0135/N'
title: "The page of one order over Working and Queued"
status: Planned
labels: ["kind:story", "tier:M", "ui"]
dependencies: ['0135/K']
order: 46
---

## Goal

The board's page shows who goes back to the queue first when too many braids are at work, and lets the user choose the rule. Working is grouped by programme and sorted by that rule, and says how many braids are at work and how many wait. The title is from the first plan (one numbering over both lanes), which the user dropped on 2026-12-26.

Expected size: about 460 lines of source, page and docs in 12 files, and its tests.

## Start here

- `braids/0135-work-at-the-pace-of-the-usage/K-one-order-over-working-and-queued/`: `mockups/round-3/` (the approved pictures, minus "My order"), and `report.md` (the order's function, the setting and the marks).
- `src/board/model.ts` (the lanes), `src/board/programme.ts` (the counts), `src/board/pace-view.ts`, `src/commands/board.ts` (`postAction`, `actionRefused`).
- `web/src/Lanes.tsx` (`HeldFold`), `web/src/App.tsx`, `web/src/Limits.tsx`, `web/src/Pace.tsx`, `web/src/Hold.tsx`, `web/src/Groups.tsx`.

## Change

- **The setting** "Too many at work: who goes back first?" in the usage panel, above the providers: "Started first" and "Closest to done", each with its one line, and "Applies to every project on this computer."
- **One new page action** that changes only this rule, behind the same guard as the other actions, on the phone too. It takes only the two known values and can't change the mode or any other setting.
- **Working** is grouped by programme and sorted by the rule, with the position in the round badge, counted from 1 per programme. The lane says "Sorted by: started first", which opens the setting. Under closest to done each card says how many strands are left.
- **The mark** "Goes back after this step" on the cards 0135/K marked, and the panel's line "5 at work, 3 places: 0215 and 0219 go back after their step. Nothing is stopped midway." No card is marked while the pace only measures.
- **"N at work, M waiting"** under Working for all programmes and in each programme's heading against its limit. At work: an agent or a run works on it now. Waiting: only CI, a recorded wait, or nothing going on. Small fixes are counted apart.
- **Queued** counts from 1 per programme. A held braid of the line stands dimmed at its own position and isn't counted there; its full card with the buttons stays in Held. The fold on top goes. The heading says "2 held braids in the line · 2nd and 3rd", with the hint "Held: skipped when a place frees, and back at the same spot after Release".
- **"Back to the queue"** stays on every Working card, except one that is stopping for a hold, as today.
- **Even use, shown again** (the user missed it, 2026-12-26: "the 'current ideal usage' bar which show where we are in the week"; 8508efa6 took it out with the old bar). One calculation in `src/board/pace-view.ts` for both places: the use now if the window were used evenly from 0% at its start to the aim at its reset.
  - The bar on each provider's chip in the header (`ChipWindow`, `web/src/Pace.tsx`) gets a marker at the percent that would then be left, clearly different from the tick of the pause threshold. The chip's tooltip says both in words, like "68% left; even use would leave 69% now". On the phone too.
  - The week's chart in the usage panel gets a thin line from 0% at the start to the aim at the reset, labelled "even use".
  - No marker and no line when the window's start or reset isn't known. It only shows: no place, band or decision depends on it.
- **From 0135/K's re-check** ([comment](https://github.com/exones/braid/pull/822#issuecomment-8092197466)), each with a test where it changes behaviour: the list of kept places is worked out only with the mode `on`, and once per provider, not twice; a kept place is named as kept also between the merge and its `done` record; a launch that fails gives its programme's turn back (`releaseClaim`, `src/pace/gate.ts`, from 0135/J); a count for which the pace was turned on halfway acts as `on` only from the next one, since the tick reads the mode twice (`paceTick`, `src/pace/tick.ts`; [comment](https://github.com/exones/braid/pull/822#issuecomment-8092454879)).
- `docs/decisions.md`: what changes in D0180.8 (Working stays one mixed list) and D0180.7 (the fold); `docs/board.md` follows.
- Shared: `src/board/model.ts`, `src/board/lane-moves.ts`, `web/src/App.tsx` and `docs/board.md`. 0204/C (Moves, Hold and Release go out the same way) waits for this in `main` and touches the same moves: keep the changes there small.

## Already decided

- The user, 2026-12-26 (noisy-lantern-m34n, B): two rules, the pictures of round 3 and the page action, minus everything of "My order". No new mockup round: what the pictures don't show follows them, and the report names it with a screenshot.
- The user's notes of 2026-12-25: "place" is the pace's word, "position" the order's; the same round number on every card of the line; held braids dimmed at their own spot.
- The PM, 2026-12-26: even use needs no mockup round; if the user wants it sooner, it becomes a small fix of its own and leaves this strand.
- The board has no dark theme.

## Out of scope

- "My order", dragging or ▲ ▼ in Working, one numbering over both lanes, the "Order" list. The order, the marks and the launch (0135/K). Turning the pace on from the page. Skill texts.

## Plan

1. Pure page logic in `src/board/working.ts` (order, positions, counts, small fixes) and `pace-view.ts` (even use, marks, the panel and note lines).
2. The server adds each Working card's order facts and "at work" (`src/board/rank.ts`, from the feed), so `model.ts` only gets two optional fields.
3. The `pace-goes-back` action (the rule only); K's four re-check points (`view.ts`, `gate.ts`, `tick.ts`).
4. The page: `web/src/Working.tsx`, the setting, the marker and line, the Queued lane's held braids.
5. Tests of the changed modules, docs, screenshots on a temporary board.

## Completion

- [x] The rule can be changed on the page, on a desktop and a phone, and nothing else about the pace can
  Proof: action tests: both values, an unknown value refused, another setting or the mode refused, a request without the guard's headers refused.
- [x] Working is sorted by the rule, and the marked cards are the ones 0135/K marked
  Proof: board tests with the same data under both rules, and with the pace only measuring (no mark).
- [x] "N at work, M waiting" counts as described, and no braid counts in two lanes
  Proof: board tests: an agent at work, only CI, a timed wait, all work merged, a braid in the line, a held braid of the line, a small fix.
- [x] The chip's bar and the week's chart show where even use would be now, clearly different from the pause threshold, and nothing else depends on it
  Proof: tests at the window's start, middle and end and with an unknown start; pictures of the chip and the chart, desktop and phone, in the PR; `docs/board.md` says it.
- [x] The page matches the pictures the user approved
  Proof: screenshots of the built page on made-up data, desktop and phone, next to the approved pictures; every difference named in report.md.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section; the CI runs on both systems for the tests.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
