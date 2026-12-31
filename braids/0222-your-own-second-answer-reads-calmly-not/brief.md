---
id: '0222'
title: "Your own second answer reads calmly, not as a failure"
status: Planned
labels: ["kind:story", "tier:S", "sprinter"]
dependencies: []
delivery: epic
---

## Goal

When the user answers one question twice (once in an agent's thread, once on the board), the board says so in words that make sense, keeps the answer that was recorded, and shows no red failure.

Expected size: about 100 lines in 5 files.

## Cause

On 2026-12-31 the user answered a question in the coordinator's thread ("A BUT can't we measure it …") and pressed A on the board. The agent recorded the first one 6 s after the press, before the board's own write, so the board's click was refused as already answered. The page then showed: "You answered 6 s after you: “A BUT …”. Yours was “A”. The agent works with that one.", the buttons **Keep theirs** and **Change it to mine**, and the red bar "Outgoing: 1, 1 failing". The user called it weird.

- `Already` in `web/src/CameBack.tsx` has one text for "somebody else was first". When `decided.by` is the user, "You … after you", "theirs" and "mine" are all the same person.
- `rowFails` in `src/board/outgoing-view.ts` counts every refused click as failing, also one that only came second. Nothing failed there: an answer is on the record and the agent has it. `refusedEntry` does the same for a click the board refused as the page sent it.

## Change

- **The recorded answer is the user's and says the same** (the same option, or the same text, ignoring case and outer spaces): the click ends by itself. No card, no line, no note.
- **The recorded answer is the user's and differs:** the card says "You answered this twice. On the record: “<that answer>”; the agent works with it. Your press here was “A”." The buttons are **Keep the recorded one** (primary) and **Use “A” instead**, which shows what it would change and asks, as today. A long typed answer is cut on the button, not in the text. The same when the user withdrew or dismissed it before.
- **The PM answered first:** the text and buttons stay as they are.
- **Not a failure.** A click that came second, whoever was first, isn't counted as failing and doesn't make the Outgoing line red; it counts as a note to read until its card is dealt with. In the list its step reads "already answered", not "✕ refused". Every other refusal stays red.

## Already decided

- By the PM (2026-12-31): the wording above, no mockup round (small, easy to change back); a picture of the phone view goes into the PR. The first recorded answer keeps counting; nothing is merged or changed without a press.
- An answer that only starts with the same letter ("A BUT …") differs: the words may matter, so the card is shown.
- "The same" is decided from the recorded answer itself, never from the wording of an error message alone.
- Part 3 of leftover 2026-12-29-6czs (the same letter answered elsewhere first still offers "Change it to mine") is done here; its parts 1 and 2 stay open.
- Two other fixes are under way in `web/src/Rows.tsx`, `web/src/Questions.tsx` and `src/board/model.ts` (0220, 0221): stay out of what they change; whoever merges second resolves `docs/board.md`.

## Plan

Tests first, beside the existing ones of the Outgoing page, shown failing on today's code; then `src/board/outgoing-view.ts` and `web/src/CameBack.tsx`, then the docs.

## Completion

- [ ] The user's own differing answer reads as above, with those two buttons; the PM's case is unchanged.
  Proof: page tests in `test/board-outgoing-page.test.ts` that fail on today's code, for the user first, the PM first, and a press before and after the recorded answer; a phone screenshot in the PR on made-up data.
- [ ] The same answer twice leaves no card, line or note, for a click on the board's list and for one the page kept.
  Proof: one test each; a counter-test that "A BUT …" against "A" still shows the card.
- [ ] A click that came second isn't red or counted as failing; every other refusal still is.
  Proof: tests of `lineOf` for both, that fail on today's code for the first.
- [ ] The docs describe the behaviour this braid built.
  Proof: `docs/board.md` ("What comes back", "The Outgoing line") says it.
