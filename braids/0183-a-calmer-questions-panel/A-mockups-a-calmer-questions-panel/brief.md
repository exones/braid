---
id: '0183/A'
title: "Mockups: a calmer Questions panel"
status: Planned
labels: ["kind:task", "tier:S", "ui", "ask:scope"]
dependencies: []
order: 10
---

## Goal

One page of mockups on test data that shows the calmer Questions panel, so the user approves its design before any code. Nothing else is built.

Expected size: one self-contained HTML file of about 700 lines, plus `report.md` and screenshots.

## Start here

- The parent brief `../brief.md`, "Already decided": every rule the frames must show.
- `docs/design/board-mockups/questions-panel.html`: today's approved mockups; start from its look.
- `web/src/Questions.tsx`, `web/src/QuestionControls.tsx`: the panel, its rows and filters as built.
- `web/src/App.tsx`: `ProgrammesPanel`, `useSidePanels`, `NARROW` and `Board` (the lanes' grid), to match the real board.
- `src/board/demo.ts`: realistic names, handles and items.
- `docs/board.md`, "The Questions panel" and "On the phone".

## Change

- `mockups.html` in this folder, light and dark, self-contained, opened from the folder. The frames:
  1. The whole board at 1920 px: programmes, questions, lanes. Two projects, a mix of braid and PM questions.
  2. The same at 1400 px and 1280 px: which panel is open, how wide the lanes are, when they scroll sideways. State the lane minimum and the panel's smallest, first and largest width.
  3. The drag: the edge at rest, under the pointer and while dragged, and the panel at its smallest, first and largest width. The rows are readable in each. Make the edge really draggable. Show how it works from the keyboard and how to go back to the first width.
  4. The bottom of the panel: Not active, Snoozed and Decided, folded with their counts, then Not active and Snoozed unfolded. Each Not active row says why it is there (held by whom, queued at which place, not started). Each Snoozed row says until when and has "Bring back".
  5. The snooze menu on a question and on a programme: Tomorrow, 3 days, Next week, Pick a date, each with the day it means. A T3 approval and a merge request show their extra line (parent decision 14).
  6. Badges: "stops braid", "can't start", "stops programme", "blocks 3" and none. A PM question about a braid, a strand and a plan row with no braid yet, beside a purely PM one.
  7. Around the panel: a Working card with the snoozed badge, a snoozed programme's card, a question marked "back from snooze".
  8. The phone, only where this braid touches it: the snooze button and its sheet, and the folded groups.
- A short note beside each frame on what is new against today's board.
- `report.md`: the design choices, and the open questions for the user as lettered options, recommended first.
- Commit and push the page and report, then end your run and stop: no PR yet. The coordinator takes the mockups to the user. Each verdict comes to you as a message; log it, revise, stop again. Open the PR only after the approval, on the coordinator's word.

## Already decided

- Everything under the parent's "Already decided" is binding.
- Desktop buttons are icons with their words in the tooltip; on the phone they are at least 44 px high.
- Test data only. No client names, local paths, user or host names in the page or its screenshots.

## Out of scope

- Any change to `web/`, `src/`, tests or docs.
- The phone view beyond frame 8.

## Completion

- [x] `mockups.html` shows frames 1 to 8, light and dark, and every rule 1 to 19 of the parent that can be seen is in a frame
  Proof: report.md lists each rule with its frame, or says why it can't be seen; screenshots of each frame in this folder.
- [x] The rows stay readable at the smallest panel width, and the lanes at their minimum
  Proof: report.md gives the widths measured in the page at 1280, 1400 and 1920 px; a row whose question shows fewer than about 25 characters fails.
- [x] The user has approved the design
  Proof: the approval in the user's words, in this strand's log.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md says none: only files under `braids/` change.
- [x] `braid check` passes (the PR changes only `braids/`, so the full gate isn't needed)
  Proof: its output in report.md's Verified section.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
