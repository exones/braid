# 0220: A click on a card's mark scrolls to its row in the panel

A click on a card's mark or on "nobody acted" now brings what it opens (a row: merge, T3 wait, alarm, limit, silent PM; or a question's card) into view, each time, also when its group in the panel was folded.

## What changed and why

- `web/src/Signs.tsx`: the click sends one event (`SHOW_CARD_EVENT`) in a task of its own, after the panel is drawn (and, on the phone, after the Requests tab has its old scroll place back).
- `web/src/Questions.tsx`: on that event the panel unfolds the folded groups that hold the clicked row or question card, then scrolls to it with `scrollSelf`. Only the click sends it, so a new read or a new row neither unfolds nor moves anything.
- `web/src/Rows.tsx`: a row says its project (`data-row-project`), so equal names of two projects don't mix.
- `test/signs-page.test.ts`: both kinds of row clicked twice, a question's card clicked twice, a merge row in folded groups, and a new read.
- Docs: `docs/board.md`, "The two marks" (both marks) and a new paragraph "Brought into view".

## Verified

- The test passes: `npm run build`, `braid gate -- npm run test -- test/signs-page.test.ts`: 2 pass, 0 fail.
- It fails with `web/src` as at 18201bc4: "again, with the card already open"; with the question-card part left out of the test, "the click unfolds its groups" (so the folded-group fault was real there).
- The type check (the worker gate, `npm run typecheck`): exit 0. The docs gate (`pwsh -NoProfile -File scripts/Test-DocsGate.ps1`): passed.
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
- A question's card and a folded group weren't tried in the headless browser; the test covers them (happy-dom has no layout).

## For later items

- The phone's "Outgoing" bar covers what `scrollSelf` brings to the bottom of the screen, rows and question cards; a `scroll-margin-bottom` while the bar shows would fix it.

Needs the user: none

## Impact

- components: the board's page only: a click on a card's mark or row link unfolds the panel's groups that hold what it opens and scrolls to it.
- docs: `docs/board.md`, "The two marks".
