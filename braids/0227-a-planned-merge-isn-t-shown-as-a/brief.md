---
id: '0227'
title: "A planned merge isn't shown as a forgotten one"
status: Planned
labels: ["kind:story", "tier:S", "sprinter"]
dependencies: []
delivery: epic
---

## Goal

A merge that an agent put off on purpose isn't shown to the user at all while its wait is open, and one that really was forgotten stands with the alarms in "Something broke", not among the user's questions.

Expected size: about 150 lines in 8 files.

## Cause

On 2026-12-31 a story in another project was accepted, and its merge was put off to the next morning until a nightly run was green. Two timed waits (`braid wait <id> "<why>" --until <time>`) said so. The board told the PM, and after 60 minutes put a row among the user's questions: "Merge PR #n: … Accepted, not merged. No request for its merge is open. PM told 22:39." The user asked twice what kind of request it is and why it is in the requests at all.

- The merge fault (`src/board/model.ts`, `mergeFault` and the `raise(…, "merge", …)` after it) looks for an open request for the merge, and no open wait keeps it away.
- The row (`src/board/rows.ts`, `kind: "merge"`) stands among the questions and counts as one, though there is nothing to answer.

## Change

- **A planned merge:** while the accepted item, or the braid it belongs to, has an open wait (timed and its time not passed, or on another braid and not broken), there is no merge row, no push, no message to the PM and no "Merge PR" mark for it. The card keeps its waits badge.
- **When the wait ends** (its time passes, it is met or withdrawn) and the PR still isn't merged and nobody asks for it, the fault starts then: the PM is told first, and the user's row comes 60 minutes after that, whatever was told before the wait.
- **A forgotten merge** is a row of "Something broke": "Forgotten merge: PR #n", the item's title, and "Accepted <time>, nobody asked for its merge. <who was told and when>. Nobody acted." Its buttons are Open PR, Open thread and Leave it, as for the other alarms; the card's mark is the "Something broke" one, and the Kind and Asked-by filters treat the row as an alarm. Without a PM it comes after ten minutes, no longer at once, so that the moment between an acceptance and its handover raises no alarm.
- A handover (an open request for the merge) stays among the questions with its Merge button, as today.

## Already decided

- By the user (2027-01-01, chat, "A"): both changes, now, as an exception to the feature stop. It changes the design approved in 0205 (No Needs you lane), where merge rows stood among the questions.
- By the PM: the texts above, the ten minutes without a PM, and no mockup round (small, easy to change back); a picture of the panel goes into the PR, on made-up data.
- The rules of 0205/F and 0205/G for a snoozed question, a hold, a limit pause and a braid that isn't active stay, but for where the row stands and its words.
- No change to what `braid wait` stores, nor to who may merge.
- Leftover 2026-12-31-6h90 (The "Accepted, not merged" card ignores an open timed wait) is done here.

## Plan

Tests first, beside the existing ones for the merge row, shown failing on today's code; then the fault, the row and the card's mark, then the docs.

## Completion

- [x] An accepted PR with an open wait on its item or its braid shows no row, mark, push or message, and the climb starts afresh when the wait ends.
  Proof: tests that fail on today's code for a timed wait and a wait on another braid, before and after the end, with the PM told before the wait; a counter-test that a broken wait doesn't hide the merge.
- [x] A forgotten merge stands in "Something broke" with its words and buttons, isn't counted or filtered as a question, and "Leave it" works on it; a handover stays a question with Merge.
  Proof: tests of the row, the card's mark and the filters, with and without a PM; a screenshot of the panel in the PR on made-up data.
- [x] The docs describe the behaviour this braid built.
  Proof: `docs/board.md` ("Alarms climb", "What broke", "The two marks") and a line in `docs/decisions.md` say it, with no text left that puts merge rows among the questions.
