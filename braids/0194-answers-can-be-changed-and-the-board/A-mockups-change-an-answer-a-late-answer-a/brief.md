---
id: '0194/A'
title: "Mockups: change an answer, a late answer, a restart that fails"
status: Planned
labels: ["kind:task", "tier:S", "ui"]
dependencies: []
order: 10
---

## Goal

One page of mockups on test data shows how the user changes an answer, sends one that came too late, and what a restart the board can't do looks like, so the user approves the design before any code.

Expected size: one self-contained HTML file of about 500 lines, `report.md` and screenshots.

## Start here

- The parent brief `../brief.md`, "Already decided" 4 to 16: the rules the frames must show.
- `web/src/Questions.tsx`: `Opened`, `DecidedRow`, `SendLine`, and `web/src/sends.ts` with `src/board/sends.ts`: what a sent, refused or closed answer shows today.
- `braids/0183-a-calmer-questions-panel/A-mockups-a-calmer-questions-panel/mockups.html`: the approved look of the panel; start from it.
- `src/board/demo.ts`: realistic names, handles and items.

## Change

- `mockups.html` in this folder, light and dark, self-contained, each frame at desktop width and at 390 px:
  1. Just answered: the line of the sent answer with Change, and how long it stays reachable after the next question opens.
  2. Change opened: the facts above the options (closed by whom, with what, when; agent told or not; worked since; PR merged or item Done), the old option marked, one tap on another sends. Four cases: agent not told yet; told and working; the item's PR merged; the PM's answer overruled by the user.
  3. The same from Decided, later; a dismissed and an acknowledged request; one with no options (free text).
  4. After the change: the Decided row with the new answer, the old one still visible, and "told" or "not told yet".
  5. The change refused because someone answered in the meantime.
  6. Too late: the question closed while the user was typing, and while the answer was being sent. The text stays, with who closed it and why, and one button sends it anyway.
  7. The board can't start a fresh session: the request as the user sees it when signed out of T3, and when the start keeps failing. And the quiet line on the card while a restart is on its way.
- The page is read top to bottom, one thing after another: the change-an-answer flow first (frames 1 to 5), step by step, each step saying in a line what the user sees and what they can do; then the late answer (6), then the restart (7).
- A short note beside each frame: what is new against today.
- `report.md`: the design choices, and the open questions for the user as lettered options, recommended first.
- Commit and push, then end your run and stop: no PR yet. Each verdict comes to you as a message; log it, revise, stop again. Open the PR only after the approval, on the coordinator's word.

## Already decided

- Everything under the parent's "Already decided" is binding.
- Desktop buttons are icons with their words in the tooltip; on the phone they are at least 44 px high.
- The PC is at full load: no test runs, no gate and no build beyond what the page and its screenshots need.
- Test data only: no client names, local paths, user or host names in the page or its screenshots.

## Out of scope

- Any change to `web/`, `src/`, tests, docs or skills. The Merge button, which keeps its own confirmation.

## Completion

- [ ] `mockups.html` shows frames 1 to 7, light and dark, at desktop width and 390 px
  Proof: report.md maps each of the parent's decisions 5 to 16 to a frame, or says why it can't be seen; a screenshot of each frame in this folder.
- [ ] From the answer, a correction takes two taps, with the facts on screen before the second
  Proof: report.md lists the taps for frames 1 and 3; a third tap on an option question fails.
- [ ] The user has approved the design
  Proof: the approval in the user's words, in this strand's log.
- [ ] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md says none: only files under `braids/` change.
- [ ] `braid check` passes (the PR changes only `braids/`, so the full gate isn't needed)
  Proof: its output in report.md's Verified section.
- [ ] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
