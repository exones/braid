---
id: '0166/E'
title: "Live-check fixes: owner codes, header count, address edge cases"
status: In Progress
labels: ["kind:task", "tier:S", "ui"]
dependencies: []
order: 50
---

## Goal

Fix what the PM's live check of the final PR (#584 at 8f4242bb, on the demo board) found, so the board matches the mockups the user approved "as drawn" (rainy-garden-ni19) and the address handles its edge cases.

Expected size: about 150 lines in 6 files.

## Start here

- The braid's brief and report; 0166/A's mockup `docs/design/board-mockups/questions-panel.html` (scenes `d-owner`, `d-filter-applied`, `d-cards`).
- `web/src/Questions.tsx`, `web/src/QuestionControls.tsx`, `web/src/RequestChip.tsx`, `src/board/filter.ts`, `src/board/question-list.ts`.

## Change

Must fix (the approved design):
1. **Code column:** a row shows the owner, the braid or strand (`0004/B`, `0006`) or `PM` for a programme's own request, as the mockup draws it, not the request's name (`q-a001`). Inside a programme group this is the only place the braid shows. The request's name moves to the expanded part.
2. **Header count:** "Questions N" follows the filter and counts as the "x of N requests" line does (FYIs included).

Small:
3. A link naming a braid with no open request (`?qbraid=demo/0011`) keeps its chip and shows "0 of N" with a line saying the braid has no open requests (settles leftover 2026-12-15-8f0z).
4. A repeated parameter (`?qproject=api&qproject=mail`) is read as well as commas.
5. Kind values in the address are read case-insensitively (`?qkind=fyi`).
6. A programme card with no requests shows "No open requests", as the mockup does.

Your call: a chip click closes the Programmes panel on a narrow desktop, where `d-cards` shows both open. If the layout allows only one side panel there today, keep it and say so in report.md's Deviations; otherwise keep both open.

## Already decided

- The PM's live check, 2026-12-15, binding for this round. Not in this round: the programme filter being per project, the kind menu's counts staying global, the demo's duplicated-looking mail rows.

## Out of scope

- Anything else on the board; the braid-card chip (a follow-up after 0162).

## Completion

- [x] Rows show the owner code (braid, strand or PM), the request name in the expanded part
  Proof: a component or unit test on the row's code for a strand's, a braid's and a programme's own request; a demo screenshot matching `d-owner`.
- [x] The header count follows the filter and equals the "x of N" count
  Proof: a test with a filter applied, FYIs included; a screenshot.
- [x] Address edge cases: an empty braid filter keeps its chip with "0 of N" and a line; repeated parameters and lower-case kinds read
  Proof: unit tests in `test/board-filter.test.ts`, each failing before the change.
- [x] A programme card with no requests says "No open requests"
  Proof: a screenshot of the demo's launch-v1 card.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.

## Plan

A pure `ownerCode` (strand, braid, or PM) for the row, the header count from the filtered list, braid values of the address kept when well-formed, repeated parameters and case-insensitive kinds in `src/board/filter.ts`, a "No open requests" line on a programme card; docs/board.md and the demo screenshots follow.
