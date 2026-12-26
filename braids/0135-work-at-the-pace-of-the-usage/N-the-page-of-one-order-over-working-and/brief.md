---
id: '0135/N'
title: "The page of one order over Working and Queued"
status: Planned
labels: ["kind:story", "tier:M", "ui"]
dependencies: ['0135/K']
order: 46
---

## Goal

The board's page shows the one order that 0135/K stores: every braid of a programme has its position in Working and in Queued, the user drags it in either lane, and beside Working the board says how many braids are at work and how many wait.

Expected size: about 450 lines of source, page and docs in 12 files, and its tests.

## Start here

- `braids/0135-work-at-the-pace-of-the-usage/K-one-order-over-working-and-queued/`: `mockups/` (the approved pictures, their `one-order.html` and `proposal.md`), the brief's "Already decided", and `report.md` (what the stored order gives the page).
- `src/board/model.ts` (the lanes, `queueSlotOf`, `queueRowsOf`), `src/board/lane-moves.ts` (Order), `src/board/programme.ts` (the counts).
- `web/src/Lanes.tsx` (`HeldFold`, the drag), `web/src/App.tsx`, `web/src/Hold.tsx`, `web/src/Groups.tsx`.

## Change

- Working is grouped by programme, as Queued is, sorted by the order, with the position in the round badge. Cards are dragged as in Queued; on a phone ▲ ▼. A drag changes the order only: it starts, stops and queues nothing.
- "⇅ Order" on a programme's heading opens both lanes as one list. It also shows a braid that has a position but sits in neither lane (in Needs You, or taken and not started), marked with where it is.
- "N at work, M waiting" under Working for all programmes and in each programme's heading against its limit. At work: an agent or a run works on it now. Waiting: only CI, a recorded wait, or nothing going on. Small fixes are counted apart.
- A held braid of the line stands dimmed in Queued at its own position and isn't counted there; its full card with the buttons stays in Held. The fold on top goes. The heading says "2 held braids in the line · 7th and 8th", with the hint "Held: skipped when a place frees, and back at the same spot after Release".
- A braid stopping for a hold says so on its card, with the position it keeps.
- `docs/decisions.md`: D0180.8 (Working stays one mixed list) and D0180.7 (the fold) are changed by this; `docs/board.md` follows.
- Shared: `src/board/model.ts`, `src/board/lane-moves.ts`, `web/src/App.tsx` and `docs/board.md` are also changed by 0202 (The question stands above its context, easy to read), and later by 0204 and 0205, which start after this braid's order is built.

## Already decided

- The user approved the pictures (busy-bridge-fso6 A, then tall-dolphin-mp67 A). No new mockup round: what the pictures don't show follows them, and the report names it with a screenshot.
- The hint says "place", not "slot" (the user was told with the approval). "Place" is otherwise used only for the pace; the order says "position".
- The board has no dark theme.
- The stored form and the commands are 0135/K's; this strand stores nothing new.

## Out of scope

- The stored order, hold and release, and the commands (0135/K). Moving a braid back to the queue by itself. A ranked list of programmes. Skill texts.

## Completion

- [ ] A drag in either lane, and in "⇅ Order", changes only the order
  Proof: board and page tests for each of the three, one of them checking that nothing was started, stopped or queued.
- [ ] "N at work, M waiting" counts as described, and no braid counts in two lanes
  Proof: board tests: an agent at work, only CI, a timed wait, all work merged, a braid in the line, a held braid of the line, a small fix.
- [ ] The page matches the mockups the user approved
  Proof: screenshots of the built page on made-up data, desktop and phone, next to the approved pictures; every difference named in report.md.
- [ ] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [ ] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section; the CI runs on both systems for the tests.
- [ ] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
