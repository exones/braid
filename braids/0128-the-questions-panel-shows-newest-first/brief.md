---
id: '0128'
title: "The Questions panel shows newest first"
status: To Do
labels: ["kind:story", "tier:S", "sprinter", "ui"]
dependencies: []
delivery: epic
---

## Goal

The board lists open requests newest first. User, 2026-12-04: "I would like the questions to be shown newest first. Now it's not the case." This covers the Questions panel and every other list of open requests the board shows: a card's requests (Needs You and To Review, the question in the card's box and "+N more"), the details banner, the programmes panel's Needs you and a programme's own requests. The Requests tab already lists Open and Waiting newest first.

"Newest" is when the request reached the user: `since` in `src/board/questions.ts` (the opening time `at`, or for a request forwarded or escalated through the PM the time it reached the user, `routed.since`). The code already tracks it, so no new "last activity" field (answers, estimates and reminders don't move a request).

Expected size: tier S, about 40 to 120 changed lines in 6 to 10 files. If it needs a new field on the request record or more than reversing comparators and the words around them, stop and tell the coordinator.

## Cause

- `src/board/question-list.ts` `rankQuestions`: by rank, then `Date.parse(a.since) - Date.parse(b.since)`, oldest first inside each group (D118: "Oldest first within a group").
- `src/board/model.ts` `user.sort((a, b) => (a.since ?? "").localeCompare(b.since ?? ""))` (about line 479): a card's needs oldest first; `headline` then shows the first non-handover need, the oldest (D124: "A card shows the oldest open question in its box").
- `src/board/programme.ts` (about line 141) `requests(slug)` sorts a programme's own requests oldest first; the programmes panel's Needs you lists forwarded and escalated requests "oldest first, across projects" (`docs/board.md` "Programmes").
- `src/board/demo.ts` (about line 303) builds the demo's open list oldest first.
- `web/src/Questions.tsx` and `web/src/App.tsx` use `rankQuestions` / `splitQuestions`; check that nothing in `web/src/` re-sorts requests oldest first (cards, details banner, programme cards).

## Start here

- `src/board/question-list.ts`, `src/board/questions.ts`, `src/board/model.ts` (`user.sort`, `headline`, the "oldest first" doc comments on `needs` fields), `src/board/marks.ts` (line 118 comment), `src/board/programme.ts`, `src/board/combined.ts`, `src/board/demo.ts`, `web/src/`.
- Tests: `test/board-questions.test.ts` and the board model tests that assert card needs or programme requests order (`rg -l "oldest|since" test/board*`).
- Docs: `docs/board.md` "The Questions panel" ("The order … oldest first inside each group"), "Several open requests on one item" (the card shows the **oldest**; a programme's card "oldest first"), "Requests" rule 3 ("the card's text is the oldest one's"), "Programmes" Needs you ("oldest first … The oldest first, across projects"); `docs/decisions.md` D118 and D124.

## Change

1. Questions panel: the six rank groups stay as they are (the user reads them as headed groups); inside each group the newest request comes first. Inside "Blocks several items" the one that blocks more still comes first, then newest. The tie-break by handle stays. `nextAfter` keeps opening the next row in the shown order.
2. A card's requests newest first: the needs list on items, strands and braids, so the card's box shows the newest open question with "+N more" for the others, and the lane need text (Needs You) is the newest question's. A handover's place (Merge box above the questions) is unchanged.
3. The programmes panel's Needs you and a programme's own requests (`pm/<slug>`) newest first; the demo's lists the same.
4. Every doc comment and doc line that says oldest first for these lists says newest first. Comments that mean other things (the oldest pause, Done dates, a wait's history) stay.
5. Decision `D0128.1` in `docs/decisions.md` per its Numbering paragraph, with the dated line in `docs/decisions-history.md`: open requests are listed newest first by when they reached the user, in the Questions panel inside each group, on cards and in programmes. It changes part of D118 ("Oldest first within a group") and D124 (the card shows the oldest): keep those rows with their current text corrected and put the former wording under "former wording" in the history. Reason: the user's request above.

## Already decided

- Order by when the request reached the user (`since`), not by last activity.
- The rank groups of the Questions panel stay; only the order inside them changes.
- Lane order and card order inside a lane are out of scope (cards are not requests).
- 0104/C (Size valve) changes board code on its braid branch, but not these files (`t3.ts` only in `src/board/`); if you touch a file it changes, keep it minimal and say which.
- One PR into `main`; the user merges it. Nothing personal in any commit (no user, machine or private project names, no local paths).
- Run the test picker's suggestion plus what the change reaches (board model, questions, programme and web tests); never the full suite locally, CI runs it.

## Out of scope

- A "last activity" order, a user-chosen sort, or changing the Decided list (already newest first).
- The CLI's `braid requests` order.

## Plan

Reverse the four comparators (`rankQuestions`, `asksOf` in `model.ts`, `programme.ts` `requests`, the demo list) and the web sorts (`asked`, `programmeOrder`), fix the words, update the tests that pinned oldest first, add D0128.1, run the picked tests, check on the demo board.

## Completion

- [x] The Questions panel lists newest first inside each group
  Proof: a test in `test/board-questions.test.ts` with at least three requests of different times in one group (and one in another group) asserting the order; it fails before the change.
- [x] A card's requests and its shown question are the newest; programme requests and the programmes panel's Needs you are newest first
  Proof: model tests with three requests of different times asserting the needs order and the card's shown question, and a programme test with three requests; they fail before the change.
- [x] Docs and decision updated
  Proof: report.md lists each changed line in `docs/board.md`, `D0128.1` with its history line and the former wording of D118 and D124; the docs gate passes.
- [x] Checked live on a test board
  Proof: a screenshot path in report.md of a board started on a free test port (never 7800) with a temporary `.braid/` holding at least three test requests of different times (never the real `~/.braid` or real threads), showing the Questions panel newest first.
- [x] The chosen tests and the docs gate pass; `braid check` prints `braids OK`
  Proof: the commands and their summary lines in report.md, with what was added to or dropped from the picker's suggestion and why.
