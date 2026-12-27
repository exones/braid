---
id: '0209/D'
title: "The app on the phone: questions first, then the whole board"
status: Planned
labels: ["kind:story", "tier:M", "ui"]
dependencies: ['0209/A', '0209/C']
order: 40
---

## Goal

On the phone braid looks and works as the user approved it in 0209/A: the questions first, then what is happening, then the whole board.

Expected size: about 650 lines in 8 files, and 300 of tests. The coordinator brings this brief in line with the approved mockups before it starts.

## Start here

- 0209/A's `design.md`: the approved screens. They win over this brief.
- `web/src/App.tsx` (`usePhoneView`, the lane tabs, `PhoneProgrammes`, the details), `web/src/Questions.tsx`, `web/src/index.css`.
- `src/board/tap.ts` and `web/src/waits.ts` (Take back, from 0208, A slipped tap on the phone can be taken back); what 0204 (Board clicks are instant and never lost) and 0205 (The board has no Needs You lane) left in `main`: the outgoing line, the Questions panel with the alarms.
- `docs/board.md`, "On the phone".

## Change

- Below 768 px, in the browser and in the installed app alike:
  - the start with the questions, as approved;
  - "What's happening": running, waiting, done today;
  - the whole board: lanes, programmes, details, inbox, metrics, each at most two taps away;
  - a merge, and anything hard to undo, behind a confirmation; talking to the PM opens the thread in T3's phone app.
- In the installed app: room for the system's bars, and Android's Back closes what is open before it leaves the app.
- Shared: the components of `web/src/Questions.tsx`, used by the desktop panel too.

## Already decided

- One page for phone and desktop, as today; no second app and no new package.
- This starts from the board without the Needs You lane: 0205 comes first (the user, 2026-12-26).
- Buttons are at least 44 px high, and an answer, Dismiss or Acknowledge keeps 0208's Take back.

## Out of scope

- The desktop layout; a dark theme (0098, Board and CLI polish); question groups (0096).

## Completion

- [ ] Every approved screen is built
  Proof: pictures at 360x804 and 360x640 beside each approved one, on the demo board; each difference named in report.md.
- [ ] Everything the phone could do before, it still can
  Proof: a list in report.md of today's phone actions (from `docs/board.md`) and where each is now; tests of answer, merge, snooze, queue and hold from the new screens.
- [ ] Nothing changes from 768 px up
  Proof: the existing board tests; pictures at 1600 px before and after.
- [ ] A question that arrives, closes or changes while another is open doesn't move the buttons under the finger
  Proof: a test of the page's state; a try in a browser at phone size on the demo board, with a question closed elsewhere while one is open.
- [ ] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [ ] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section; CI runs the tests.
- [ ] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
