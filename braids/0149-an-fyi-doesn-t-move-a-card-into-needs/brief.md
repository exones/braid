---
id: '0149'
title: "An FYI doesn't move a card into Needs You"
status: To Do
labels: ["kind:story", "tier:S", "sprinter"]
dependencies: []
delivery: epic
---

## Goal

Programme pm/autonomous-dev-machine (PM thread 9b3a8157-f696-45de-ac39-f35a4a90cf9b), fast lane. The user, 2026-12-10: "even for your information request moves a card into needs you lane". An FYI (`braid ask --kind fyi`, stored kind `look`) blocks nothing, but the board puts its item in Needs You like a question.

Cause: `headline()` in `src/board/model.ts` takes the newest open request that isn't a `review` and returns `waiting(...)`, so an FYI is Needs You (`docs/board.md`, "How an item's lane is chosen", rule 3, lists "or an FYI" on purpose). The Needs You count (`needsYouCount` in `src/board/question-list.ts`) counts the lane's cards, so an FYI also raises it, while the Questions panel's rail already leaves FYIs out.

After this story, an item whose only open requests to the user are FYIs keeps the lane its other state gives (Working, Queued, To Do, Done, ...) and shows the FYI as a line on its card, with the FYI mark (👁) and the Acknowledge and Dismiss the panel already has. An FYI never puts a card in Needs You and never counts in the Needs You count; a question, decision, plan or action beside it still does.

## Already decided

- The user's request decides the rule; this amends `docs/board.md` rule 3 and D46/D124 for FYIs. Write the decision in `docs/decisions.md` (a new row, the user's words above) and the lane rule in `docs/board.md`.
- This holds for every FYI: the coordinator's, the PM's own (`--by pm`), escalated and forwarded ones. Push priority, the Questions panel's folded FYI group, `braid answer --ack` and the record format stay as they are.
- On the card the FYI uses the card's existing quiet line (the style of the PM's line, "the PM is handling ...") plus the FYI mark; no new component. Put two screenshots of the built board in the report (a card with only an FYI, and one with an FYI and a question), from the board's demo data (`src/board/demo.ts`), never a real project's.
- The programme card: check `src/board/programme.ts` (`section`), where a PM's FYI on the programme (`braid ask pm/<slug> --kind fyi`) may make the programme "needs"; apply the same rule there.

## Completion

- [x] An item whose only open request to the user is an FYI stays in the lane its other state gives, with the FYI line on its card; with a question beside it, it is Needs You as before
  Proof: unit tests on `derive` for both cases (coordinator's FYI, PM's own FYI, an escalated FYI), failing on the old code.
- [x] The Needs You count leaves FYIs out, and a programme whose only open request is an FYI is not in the programmes' needs section
  Proof: unit tests on the count and on the programme section.
- [x] docs/board.md rule 3 and docs/decisions.md say so
  Proof: the diff of both files in the PR.
- [x] report.md written: what changed, the two screenshots, Verified, Assumed or not checked
  Proof: report.md in the PR, with the screenshots, ## Verified and ## Assumed or not checked.

## Plan

- `headline()` in `src/board/model.ts` leaves FYIs out of the lane; `asksOf` keeps an FYI from hiding the PM line and builds the FYI quiet line (`PmLine.fyi`).
- `src/board/programme.ts`: the programme's own, forwarded and card FYIs never make the needs section or the need.
- Card line in `web/src/App.tsx`, `pmTip`, `handled` and `braid status` take the flag; docs/board.md rule 3, docs/decisions.md D0149.1; demo gets a second FYI for the screenshots.
