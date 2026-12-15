---
id: '0166/A'
title: "Questions panel: grouped, filtered, one line each"
status: To Do
labels: ["kind:story", "tier:M", "ui"]
dependencies: []
order: 10
---

## Goal

The Questions panel can be read by where a request comes from: grouped by owner (project, then programme or braid) by default, with a Group by switch, filter chips and a search box, each request one line that expands on click. Before anything is built, the worker makes the mockups for the whole braid (this panel and the cards' count chip of 0166/B and 0166/C), on the demo board, desktop and phone, and stops for the user's review.

Expected size: about 700 lines in 8 files, plus the mockups.

## Start here

- The braid's brief (`../brief.md`), "Already decided" 1 to 7, and `../background.md`: what the board does today.
- `web/src/Questions.tsx`: the panel today; `src/board/question-list.ts`: `RANKS`, `rankQuestions`, `splitQuestions`, shared by the server and the page.
- `src/board/questions.ts`, `Question`: the fields a request carries (`id`, `programme`, `act`, `who`, `blocks`, `rank`, `escalated`, `t3`, `since`, `age`).
- `src/board/filter.ts` and `src/board/route.ts`: the address's `?projects=` and `?programme=`; `test/board-filter.test.ts`, `test/board-questions.test.ts`.
- `docs/board.md`, "The Questions panel" and "Programmes"; `docs/design/board-mockups/queued.html` and `programmes.html`: the style earlier mockups followed.
- `src/board/demo.ts`: the demo board's data (`braid board --demo`).

## Change

- **Mockups first**, as HTML in `docs/design/board-mockups/` on the demo board's data, desktop and phone:
  - the panel grouped by owner, a group collapsed and one open, the headers with count and oldest age, escalated and T3 requests pinned on top, one request expanded with its context and answer buttons;
  - the Group by switch and the panel grouped by kind, by urgency and by none;
  - the filter chips (project, programme, braid, kind, who asked) and the search box, with a filter applied and its removable chip;
  - a programme card in the Programmes panel and a braid card in the lanes with the count chip ("❓ 3 · 2 decide · 1 do"), and the panel as a click on each opens it; on the phone the Requests tab.
  Add demo requests if the demo has too few to show grouping (several projects, programmes and braids, each kind). Then **stop**: the user reviews the design through the PM before anything is built (converge loop); each verdict goes into this strand's log.
- Then build the panel:
  - `src/board/question-list.ts`: pure grouping, filtering and search functions beside `rankQuestions` (which stays the urgency order); the pinned set (escalated, T3) taken out first in every grouping.
  - `src/board/filter.ts` (or `route.ts`): the panel's filter and grouping in the address, read and written like `?programme=`; unknown values dropped.
  - `web/src/Questions.tsx`: groups, collapse, one-line rows that expand, the Group by switch (remembered in local storage, the address winning when it names one), the filter chips and search; the phone's Requests tab the same.
  - If a request lacks its programme for the owner grouping (a braid's request carries only `who`), add the field in `src/board/questions.ts`; nothing else in `model.ts` or `programme.ts`.
- Shared: `src/board/question-list.ts`, used by the server (`src/board/questions.ts`, `model.ts`) and the page (`Questions.tsx`, `App.tsx`); 0162/D changes it too (braid 0162).

## Already decided

- The braid's "Already decided" 1 to 7.
- `RANKS` and the rank of a request stay as they are; the urgency grouping is today's order.

## Out of scope

- The cards' count chips: built by 0166/B and 0166/C from these mockups.
- The lanes and the Needs You card's layout (0162/E).

## Completion

- [x] Mockups of the panel (each grouping, filters, search, a request expanded) and of both cards' count chip, desktop and phone, on the demo data, approved by the user through the PM
  Proof: the HTML files under `docs/design/board-mockups/` in the PR and the approving answer in this strand's log.
- [x] Grouping by owner (project, then programme or braid), kind, urgency and none, with escalated and T3 requests pinned first in each
  Proof: unit tests in `test/board-questions.test.ts` on a fixed list covering every grouping; a test that fails if the pinned requests aren't first.
- [x] Filters by project, programme, braid, kind and who asked, and the search, combine; the filter and grouping round-trip through the address and unknown values drop
  Proof: unit tests in `test/board-filter.test.ts` (or a new test file) for each filter, a combination, and the address round trip.
- [x] The panel shows groups that collapse with count and oldest age, one-line requests that expand to context and answer buttons, the Group by switch remembered, on desktop and phone
  Proof: screenshots of the demo board under `docs/design/board-screenshots/`, desktop and phone, one per grouping and one expanded request.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.

## Plan

Mockups (done, approved as drawn), then `question-list.ts` grouping and filter functions and the `owner` field of a request, the address functions in `filter.ts`, the panel in `web/src/Questions.tsx` with its controls in `web/src/QuestionControls.tsx`, demo requests, tests, screenshots, docs.
