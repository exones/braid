---
id: '0220'
title: "A click on a card's mark scrolls to its row in the panel"
status: Planned
labels: ["kind:story", "tier:S", "sprinter"]
dependencies: []
delivery: epic
---

## Goal

A click on a card's mark ("Waits for you", "Something broke", "nobody acted · it's in your Questions") brings its row in the Questions panel into view, on a desktop and a phone. Today the row opens but can lie below the screen, so it looks as if nothing happened.

Expected size: about 60 lines in 3 files.

## Cause

`QuestionCard` in `web/src/Questions.tsx` scrolls itself into view when it opens (`scrollSelf` from `web/src/waits.ts`). `RowCard` in `web/src/Rows.tsx`, new with 0205 (The board has no Needs You lane), doesn't. Found in the live check of PR #865 (leftover 2026-12-31-g8lg): on a desktop the row was about 350 px below the screen.

## Change

- `RowCard` scrolls itself into view with `scrollSelf` when a mark on a card, or a link that names the row, opens it. A row that is already in view doesn't move (`block: "nearest"` does that).
- Also when the same mark is clicked again after the user scrolled away while the row stayed open.
- Not when the page only reads the board again, and not when a row appears by itself: the page never moves without a click.
- The rows that don't fold (a merge, a wait in T3, a limit, a silent PM) behave the same.

## Already decided

- Use `scrollSelf`, not a scroll of its own: it notes that the page moved, which guards a tap right after it.
- No change of the panel's order, the texts or the marks.

## Plan

A test beside the existing ones of the panel's rows and marks, shown failing on today's code; then `RowCard`, and the caller if it has to say that a click opened the row.

As built: the click (`openInPanel` in `web/src/Signs.tsx`) sends `SHOW_CARD_EVENT` once, after the panel is drawn; the panel (`web/src/Questions.tsx`) unfolds the groups that hold the row or question card and scrolls to it. No state, so a new read can't repeat it.

## Completion

- [x] A click on a card's mark brings the row into view, each time it is clicked, for a folding and a non-folding row.
  Proof: tests that fail on today's code; and once in a headless browser on a made-up board with a panel longer than the screen, at 1280 and 375 px: the row's position before and after the click.
- [x] The page doesn't move on a new read of the board or when a row comes by itself.
  Proof: a test with a row that comes with a new read, and one with an open row over a new read.
- [x] The docs describe the behaviour this braid built.
  Proof: `docs/board.md` searched for the marks; each place that names the click is right, or the report says there is none.
