# 0220: A click on a card's mark scrolls to its row in the panel

A click on a card's mark or on "nobody acted" now brings a panel row (merge, T3 wait, alarm, limit, silent PM) into view, each time.

## What changed and why

- `web/src/Signs.tsx`: the click itself scrolls to the row with `scrollSelf`, in a task of its own after the panel is drawn (and, on the phone, after the Requests tab has its old scroll place back). The scroll belongs to the click, not to `RowCard`, so a new read or a new row can't move the page and a second click on an open row works.
- `web/src/Rows.tsx`: a row says its project (`data-row-project`), so equal names of two projects don't mix.
- `test/signs-page.test.ts`: a test for both kinds of row, clicked twice, and a new read.
- Docs: `docs/board.md`, "The two marks" (both marks) and a new paragraph "A row brought into view".

## Verified

- The new test fails without the fix and passes with it: `npm run build`, `braid gate -- npm run test -- test/signs-page.test.ts`: 2 pass, 0 fail; with `web/src/Signs.tsx` set back, 1 fail ("a click scrolls to a folding row").
- The type check (the worker gate, `npm run typecheck`): exit 0.
- A new read with a row open, which also brings a row, scrolls nothing: the end of that test.
- Headless Chrome, the demo rows board from this build with a home and port of its own; row's top and bottom in px, screen height in brackets, for an alarm (folds) and a limit row (doesn't). Each row was clicked, scrolled away from, and clicked again (on the phone from the Board tab), with the same result both times. The control run has `scrollIntoView` turned off.

| Width | Row | Control, after the click | With the fix |
| --- | --- | --- | --- |
| 1280 (420) | alarm | 2130–2219 | 331–420 |
| 1280 (420) | limit | 2179–2240 | 359–420 |
| 375 (560) | alarm | 1259–1394, again 2715–2850 | 425–560 |
| 375 (560) | limit | 1316–1401, again 2772–2857 | 475–560 |

## Assumed or not checked

- On the phone the demo's failing "Outgoing" bar is fixed over the bottom of the screen and covers about the lower 50 px of the row brought there (seen in a screenshot); its chip and title show. A board with nothing going out has no bar (assumed: not tried in the browser).
- A wait in T3 and a silent PM's row weren't clicked apart from the others (inferred: the same path).

## For later items

- The phone's "Outgoing" bar covers what `scrollSelf` brings to the bottom of the screen, question cards too; a `scroll-margin-bottom` while the bar shows would fix it.
- A question's card scrolls only as it opens, so the same mark clicked again after scrolling away does nothing; on the phone the Requests tab's old scroll place may also override that first scroll (inferred from the order of the effects, not tried).

Needs the user: none

## Impact

- components: the board's page only: a click on a card's mark or row link scrolls to the row.
- docs: `docs/board.md`, "The two marks".
