---
id: '0224'
title: "A pressed Merge leaves the questions for the Outgoing line"
status: Planned
labels: ["kind:story", "tier:S", "sprinter"]
dependencies: []
delivery: epic
---

## Goal

When the user presses Merge on a merge request, the request leaves the Questions panel at once, like any other answer, and stands in the Outgoing line until the PR is merged.

Expected size: about 120 lines in 5 files.

## Cause

On 2026-12-31 the user pressed Merge on the phone. The card stayed open in the panel with a grey button and "Merging PR #873: asked at 15:18, not merged yet", until the PR was merged about two minutes later. In the user's words: "Btw merge request doesn't go now to this new outgoing bar". Every other answer leaves the list at the press.

- `entries` in `src/board/outgoing-view.ts` drops a Merge from the list as soon as T3 has the message ("its card says what is left"), so the Outgoing line forgets it just when the waiting begins.
- The question itself stays in the panel until the request is closed on the record (`afterClicks` takes only answers and snoozes away).

## Change

- **At the press** the merge request leaves the Questions panel and its counts, on the page and for the pushes, and the next question opens, as after an answer.
- **The Outgoing line** keeps the Merge until GitHub shows the PR merged: "Merge PR #<n>", with the steps saved, asked at <time>, merged. Waiting is not failing and not red.
- **It comes back** to the panel with its reason when it is refused, closed without a merge, may not have been asked, or isn't merged an hour after it was asked, as those cases are told today.
- **The braid's card** on the board keeps its line "Merging PR #<n>: …" as today. A Start changes nothing.

## Already decided

- By the user (2026-12-31): a pressed merge request goes to the Outgoing line.
- By the PM: no mockup round (small, easy to change back); a picture of the phone view goes into the PR. The push for a click that has been outgoing for 10 minutes doesn't fire for a Merge that T3 has: an agent is at work on it.
- What the click asks, its checks before asking, Take back and Retry stay as they are; nothing new is stored.
- It starts after 0222 (Your own second answer reads calmly, not as a failure) is in `main`: both change `src/board/outgoing-view.ts`.

## Plan

Tests first, beside those of the Outgoing page and of the Start and Merge clicks, shown failing on today's code; then `src/board/outgoing-view.ts` and what feeds the panel and the counts; then the docs.

## Completion

- [ ] After the press the request is out of the panel and every count, also after a reload and on a second page, and in the Outgoing line until the PR is merged.
  Proof: page and board tests that fail on today's code, for a Merge before and after T3 has it; a phone screenshot in the PR on made-up data.
- [ ] It is back in the panel, with its reason, in each of the four cases above.
  Proof: one test per case.
- [ ] A waiting Merge is neither red nor counted as failing, and sends no 10-minute push.
  Proof: a test of the line and one of the push.
- [ ] The docs describe the behaviour this braid built.
  Proof: `docs/board.md` ("The Outgoing line", "Start and Merge on their way", the push for outgoing clicks) says it.
