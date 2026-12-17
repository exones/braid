---
id: '0173/B'
title: "The programme card switches autonomy"
status: Planned
labels: ["kind:story", "tier:M", "ui"]
dependencies: ['0173/A']
order: 35
---

## Goal

The programme card shows the programme's autonomy now (and until when) and lets the user switch it, on desktop and phone: a preset, an optional until-time and a then-preset. The board writes it through 0173/A's code and tells the PM of every change and of a passed until-time.

This is a `ui` item: first mockups of the card's chip and control on test data, desktop and phone, then the worker stops; the user reviews the design (through the PM) before anything is built.

Expected size: about 450 lines in 8 files, tests included.

## Start here

- 0173/A's report: the plan value, the effective-preset function and the write call.
- `web/src/App.tsx`: `ProgrammeCard`, `ProgrammeHoldGo`, `ProgrammeClose` (a card action and its confirm), the programme details page.
- `src/commands/programme.ts`: `closeAction`, a board action on a programme; the autonomy action sits beside it.
- `src/board/programme.ts` (`toProgrammes`) and `src/board/model.ts`: what the card gets.
- `src/board/queuewake.ts`: how the board tells the PM of a plan change (baseline at first sight, send then record, the PM's own change wakes nobody).
- `src/board/demo.ts`: test data for mockups.
- `docs/board.md`, "Programmes".

## Change

- Mockups first (desktop and phone, on test data): the card's autonomy chip (preset, until-time, then-preset) and the control to change it, with the states: default, free until a time, past until; the worker stops for the user's review.
- `web/src/`: the chip and the control on the programme card (and the details page if the mockups put it there).
- The board action `autonomy` (`{ programme, preset, until?, then? }`), recorded as the user's, through 0173/A's write.
- A board waker: on a change of the programme's autonomy (not the PM's own, `--by pm`) and once when an until-time passes, one message to the PM's thread (`Autonomy: pm/<slug> now <preset> …, set by the user`).

## Already decided

- See the braid's "Already decided": the board tells only the PM; nothing rewrites the plan at the until-time.
- 0170 (Inbox sweep) merges first; the coordinator merges `main` into the braid branch before this strand starts.

## Out of scope

- A braid's own preset on its card.

## Completion

- [ ] Mockups of the chip and control, desktop and phone, on test data, approved by the user before building
  Proof: the mockup screenshots in the item's `run/` folder and the user's approval in the log.
- [ ] From the card a user sets a preset with an until-time and a then-preset, on desktop and phone, and the plan on `origin/pm/<slug>` changes as 0173/A writes it
  Proof: a live run on a test programme with screenshots (desktop and a phone-width viewport) and `git show` of the commit; the board action's test.
- [ ] The running board tells the PM once per change and once when an until-time passes; the PM's own change and a board restart send nothing
  Proof: waker tests with a fixed clock and a fake T3 runner.
- [ ] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [ ] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [ ] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections, and the final screens
  Proof: report.md in the PR.

## Plan

1. Mockups on made-up data, desktop and phone (`run/mockups.mjs` writes the HTML and PNG files); stop for the user's verdict through the PM.
2. After approval: the chip and control in `web/src/`, the board action `autonomy` over 0173/A's write, the waker, tests and docs.
