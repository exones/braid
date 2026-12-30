---
id: '0205/A'
title: "Mockups: the board without Needs You, on a desktop and a phone"
status: Planned
labels: ["kind:story", "tier:S", "ui"]
dependencies: []
order: 10
---

## Goal

The user sees and approves how the board looks without the Needs You lane, on a desktop and on a phone, before anything is built.

Expected size: one page and its pictures; no product code.

## Start here

- [The braid's brief](../brief.md): "How it works at the end" and both tables.
- The board's demo (`npm run build`, then `node dist/cli.js board --demo`) from this branch, which has 0135, 0204, 0208, 0215 and 0218: the real page to start from. Give it a home of its own (the braid's `## Autonomy`, "Isolation").
- `braids/0204-board-clicks-are-instant-and-never-lost/mockups/`: the form that worked for the user.
- `web/src/CardMark.tsx` and its look in `docs/design/board-screenshots/210-came-back.png`: the line a card already has about a click on it.

## Change

- `mockups/` in this strand's folder: one HTML page on made-up data, and a picture of each frame:
  1. The whole board, desktop: no lane, cards in their real lanes with the two marks, the header's count.
  2. One card of each kind, close up: waits for you; the question is with the PM; something broke (who was told, when it comes to you); both at once; and "something broke" on a card whose click came back (0204's red line), so that the two reds can be told apart.
  3. The Questions panel with questions, a merge row, two alarms nobody acted on and a weekly limit; an alarm opened, with Open thread, Open PR and "Leave it".
  4. The panel with nothing for the user, while two alarms are still with agents.
  5. The programmes panel: the count, and a PM that is silent.
  6. The phone (360 wide): the board without its Needs You tab, and the Requests tab with an alarm open.
- Where a choice is open, draw at most two ways and recommend one: where the alarms stand in the panel (own group below the questions, or among them), and how strong the red mark is.
- Then stop, with the pictures as a proposal to the coordinator. Each verdict goes into the log; repeat until the user approves.

## Already decided

- The two marks and the one count (the braid's brief). No new phone layout: that is 0209/D.
- The board has no dark theme.

## Out of scope

- Product code.

## Plan

1. Read the demo board for its look, then write `mockups/board.html`: one self-contained page on made-up data with one section per frame, and one dataset (8 things for the user, 2 alarms still with agents) shared by the frames.
2. Draw two ways where a choice is open: the red mark, where the alarms stand in the panel, and what the panel says while only agents have alarms.
3. Take one PNG per frame with a headless browser, named after the frame, look at each, commit, open a draft PR and stop for the user's verdicts.

## Completion

- [x] The mockups show all six frames on made-up data, desktop and phone
  Proof: the pictures in the PR, each named after its frame.
- [ ] Every verdict of the user is worked into the pictures
  Proof: the log quotes each verdict; report.md says where it went, and which of the briefs of 0205/B to 0205/D it changes, for the coordinator.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the type check's output in report.md's Verified section; the tests are proved by CI on the PR's final head.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
