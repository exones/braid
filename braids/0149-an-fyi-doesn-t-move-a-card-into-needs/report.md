# 0149 An FYI doesn't move a card into Needs You

An FYI (`braid ask --kind fyi`) blocks nothing, but the board put its item in Needs You and counted it there. Now an item whose only open requests are FYIs keeps the lane its other state gives and shows the newest FYI as the card's quiet line (👁 FYI, the style of the PM's line). A question, decision, plan, action or handover beside it works as before.

What changed:

- `src/board/model.ts`: `headline()` skips FYIs, so an FYI gives no lane and no need (so `needsYouCount`, which counts the lane's cards, leaves it out too). `asksOf` builds the quiet line (`PmLine.fyi`) while nothing else asks, and an FYI no longer hides a PM line.
- `src/board/programme.ts`: a programme's own FYI, a forwarded one and a braid's FYI no longer make the programme "needs" or its need. They stay listed.
- `web/src/App.tsx`, `src/board/marks.ts`, `src/commands/coordinate.ts`, `handled` in programme.ts: the line draws as an FYI, and it is not "the PM is handling" or a 🧭 mark.
- Docs: docs/board.md (rule 3, programmes), docs/cli.md (one clause), docs/decisions.md D0149.1 with the user's words.
- Pushes (`src/notify/message.ts`): an FYI is titled `<repo> <id>: FYI`, the PM's own `FYI from the PM`; priority unchanged. The card line reads `FYI: …` or `FYI from the PM: …`.
- `src/board/demo.ts`: a second FYI (on 0001, beside its question) for the screenshots.

Screenshots (demo data, built board): a card with only an FYI, 0003 in To Do, and a card with an FYI and a question, 0001 in Needs You: ![FYI only](fyi-only.png) ![FYI and a question](fyi-and-question.png)

## Verified

- New tests fail on the old code and pass on the new: `node --test test/board-several-requests.test.ts test/programmes.test.ts` on the old source: 4 fail (FYI alone: coordinator's, PM's own, escalated; FYI beside a question; FYI beside a handover; programme section); on the new source: 29 pass, 0 fail.
- The gate on the explicit set (23 board, programme, marks, coordinate, lane, request and notify/push files): exit 0, 304 pass, 0 fail. The stall tests (lanes, programmes) failed on the first PR head; the push-title test (notify-rule) and the card-line test (board-several-requests) assert wording the previous head did not produce ("Needs You", "the PM asks", "The PM asks you:").
- Screenshots: the built board, `node dist/cli.js board --demo --port <free port>`, project api: Needs You went from 3 cards to 2, 0003 moved to To Do with its FYI line.

## Assumed or not checked

- none about stalls: an FYI alone no longer holds the stall clock of an item or a programme (tests in lanes.test.ts and programmes.test.ts, failing on the first PR head).
- not checked: the phone layout of the new line (it reuses the PM line's classes).
- Test set: the picker said every test (an unclassified `web/src/App.tsx`); I ran the board, programme, marks, coordinate, lane and request tests that reach the changed files instead.

## Impact

- components: the board's card line and lane rule, the programmes panel's needs section, `braid status` card text (the FYI line).; the push title of an FYI (`src/notify/message.ts`), as `braid notify` and the phone show it.
- docs: docs/board.md rule 3 and the programmes' needs text; docs/cli.md; docs/decisions.md D0149.1.
- data: none; records and the Questions panel (its FYI group, Acknowledge, Dismiss, push priority) are unchanged.
- client communication: none beyond the docs.
