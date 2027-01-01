# 0227: a planned merge isn't shown as a forgotten one

## What changed

- **A planned merge** (`src/board/model.ts`, `mergePlanned`): while the accepted item or its braid has an open wait (timed and still ahead, or on another braid and not broken), there is no merge need, fault, row, push, message or card mark. The alarm's clock is dropped, so when the wait ends the PM is told first and the row comes 60 minutes after the start, whatever was told before.
- **A forgotten merge** is a "Something broke" row (`src/board/rows.ts`): "Forgotten merge: PR #n · title", "Accepted <time>, nobody asked for its merge. …", Open thread, Open PR, Leave it. The card carries the "Something broke" mark and no "Merge PR" mark (`src/board/signs.ts`), also when a question or pause is the card's need. The card's detail banner says "Something broke" for it.
- Without a PM it comes after ten minutes, not at once (`src/board/climb.ts`).
- A handover stays a question with Merge. The push key of the old merge row is kept, so an update alone pushes nobody again.
- Docs: `docs/board.md`, `docs/decisions.md`, README.
- Tests: one part of the 0220 page test now folds a question's group, not a row's: no mark leads to a row in a folding group any more.

![The Something broke group with a forgotten merge, on the demo's made-up data](panel.png)

For later items: none
Needs the user: none

## Impact

- components: the board: merge alarm, Questions panel rows, card marks, pushes (title "Forgotten merge: PR #n"). `braid status` and `braid view` share the derivation.
- data: none stored differently; `.braid/broke.json` keys are unchanged.
- docs: `docs/board.md`, `docs/decisions.md`, README.
- client communication: the README line; no skill changed.

## Verified

- New tests fail on the old code: `npm run test -- test/board-rows.test.ts` with the new tests and old `src`: 142 of 328 failed, among them all five planned-wait cases and the forgotten-merge row test; the two "a wait doesn't hide the merge" counter-tests passed, as meant. `test/signs.test.ts`: 1 of 6 failed (the card mark when the need was replaced).
- After the change: `test/board-rows.test.ts` 328 of 328, `test/signs.test.ts` 6 of 6, `test/signs-page.test.ts` 2 of 2.
- Gate `npm run typecheck`: exit 0.
- The panel: `braid board --demo` from this build on its own port with a temporary home, headless Edge: `panel.png`.

## Assumed or not checked

- assumed: the other test files pass; CI runs them.
- not checked: a real project's board; nothing was installed or restarted.
