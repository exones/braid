---
id: '0166/B'
title: "Programme cards: one count chip that opens the panel filtered"
status: To Do
labels: ["kind:story", "tier:M", "ui"]
dependencies: ['0166/A']
order: 20
---

## Goal

A programme card in the Programmes panel shows its open requests as one count chip by kind ("❓ 3 · 2 decide · 1 do") instead of listing each request in full; a click opens the Questions panel filtered to that programme, with the filter a removable chip and the address linkable. Built from the mockups 0166/A had approved.

Expected size: about 200 lines in 4 files.

## Start here

- The braid's brief (`../brief.md`), "Already decided"; 0166/A's mockups in `docs/design/board-mockups/` and its log (the user's verdicts), and its report (the address parameters and functions it added).
- `web/src/App.tsx`: `ProgrammeCard`, `ProgrammeNeed`, `OneNeed`, `ProgrammeMark`, `asked`; the phone's programmes strip.

## Change

- `web/src/App.tsx`: the programme card's request list becomes the count chip, counting the PM's own requests and its braids' requests by `act`; a stall and a long turn keep their own short marks as the mockup shows them. A click opens the Questions panel (on the phone the Requests tab) filtered to the programme through 0166/A's address functions.
- The programme's details page keeps its full list, unless the mockups say otherwise.
- A count helper, if needed, goes in `src/board/question-list.ts` beside 0166/A's functions, not in `programme.ts`.

## Already decided

- The braid's "Already decided" 1, 5, 6 and 7.

## Out of scope

- The braid card's chip (0166/C); the Questions panel itself (0166/A).

## Plan

- `question-list.ts`: `countByKind`, `chipText`; `filter.ts`: `ownerChipSearch`; `web/src/RequestChip.tsx`: the reusable chip; `App.tsx`: `ProgrammeCardNeed` on the card and the phone strip, `ProgrammeNeed` stays on the details page.
- Tests on a fixed list; screenshots of the demo board; `docs/board.md`.

## Completion

- [x] A programme card shows one count chip by kind and no request text; a programme with none shows no chip
  Proof: a test of the count by kind on a fixed programme; desktop and phone screenshots of the demo board.
- [x] A click on the chip opens the Questions panel filtered to that programme, the filter a removable chip, and the same address opened fresh shows the same view
  Proof: a test that the chip's link is 0166/A's filter address for the programme; a screenshot after the click on desktop and on the phone.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
