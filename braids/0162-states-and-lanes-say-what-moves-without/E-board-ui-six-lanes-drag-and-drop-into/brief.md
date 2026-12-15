---
id: '0162/E'
title: "Board UI: six lanes, drag and drop into Queued"
status: To Do
labels: ["kind:story", "tier:M", "ui"]
dependencies: ['0162/D']
order: 50
---

## Goal

The board page shows the six lanes (braid 0162, "Already decided" 3, 4, 7, 9): Needs You (questions and PRs to merge, the card saying which), Working (with the waits badge), Queued (numbered, next in line, reordered by drag and drop), Held (who held it, why, what releases it), Not started (Planned on top, Backlog below), Done (collapsed, with a filter All / Merged / Dropped; a dropped card shows its why and Undo drop). Cards drag from Not started into Queued and back, and within Queued; each drop is one commit to `pm/<slug>` through 0162/B's writer. The buttons Queue, Unqueue, To backlog, Drop, Hold, Release and Undo drop. The phone's tabs follow; the demo and the docs' screenshots show it.

Expected size: about 800 lines in 12 files.

## Start here

- `braids/0162-…/brief.md`; 0162/D's report: the model's fields.
- `web/src/App.tsx` and the lane components; `src/board/marks.ts`; the board's action endpoints (`hold`, `go`, `start`) and their session token (`docs/board.md`, "Actions and the session token").
- `docs/design/board-mockups/queued.html`: 0145's mockup, the style to follow.

## Change

- **Mockups first**, on the demo data (`braid board --demo`): desktop and phone, every lane and section, Needs You cards for a PR and for a question, a numbered Queued lane with a drag in progress, a Held card with who, why and what releases it, Not started with its two sections, Working with a waits badge ("waits on the PM / 0162 / until 14:00"), Done with its filter and a dropped card with its why and Undo drop, the buttons. On the phone, where dragging is awkward, the plan's proposal is Queue / Unqueue and up/down on the card; the mockup shows it. Then **stop**: the user reviews the design through the PM before anything is built (converge loop).
- Then build it in `web/`: lanes and their collapse defaults (Needs You open, Done collapsed), drag and drop with a clear drop target and an undo-free confirmation of what moved, the phone tabs, the counts, the buttons and their actions (`queue`, `unqueue`, `order`, `backlog`, `drop` with a reason, `undrop`, `hold`, `release`), the Done filter, each refused with its reason as the commands are. A drop that can't be committed (no network, a moved tip after retries) puts the card back and says why.
- The screenshots in `docs/design/board-screenshots/` that show lanes, retaken from the demo board, and `docs/board.md`'s pictures.

## Already decided

- Lanes, order, meaning, buttons and drag and drop are the user's; the mockup round is about how they look and feel.
- Pictures come from the demo board, never the user's real board.

## Out of scope

- The model (0162/D), the skills (0162/F), the website (0089).

## Completion

- [ ] Mockups of desktop and phone on the demo data, approved by the user before the build
  Proof: the mockup files in the item folder and the user's answer in the log.
- [ ] The page shows the six lanes in order, Not started with Planned above Backlog, Queued numbered, a Held card saying who, why and what releases it, Needs You cards saying "merge PR #n" or the question, dropped rows marked in Done
  Proof: screenshots of the demo board, desktop and phone, under `run/`.
- [ ] Dragging into Queued, out of it and within it, and the buttons, each make the expected change (one commit to `pm/<slug>` for the queue) and move the card; a failed drop puts the card back with its reason
  Proof: server action tests on a temporary repository; a demo run of each in screenshots.
- [ ] The Done filter shows All, Merged or Dropped; Undo drop moves a dropped card to Backlog
  Proof: screenshots of each filter and an action test for Undo drop.
- [ ] The docs' board screenshots match the page
  Proof: report.md lists each picture retaken or unchanged.
- [ ] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [ ] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [ ] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.

## Plan

1. Mockups (done): `mockups/lanes.html` with four pictures: 01 desktop (six lanes, a drag from Planned into Queued), 02 Done with its filter and a dropped card, 03 buttons, the Drop dialog and a refused drop, 04 phone (Queued with up/down, Not started, Done). Stop for the user's review.
2. After approval: build in `web/` (lanes, Planned/Backlog sections, drag and drop, buttons, Done filter, phone tabs), the action endpoints on the 0162/B writer, `holdOnCard` for Queued, web strings, `demoPlans` row words, Start only for Not started; tests on a temporary repository; retake screenshots and the README image and alt text; update docs/board.md.
