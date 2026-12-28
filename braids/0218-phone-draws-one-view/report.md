# 0218: On the phone only the view you look at is drawn

## What changed and why

Below 768 px only the chosen view (Requests or Board) is in the page, so a refresh or a send no longer redraws the hidden one. The desktop-only programmes panel isn't drawn on the phone either. A wide screen is unchanged.

- `web/src/App.tsx` draws the Questions panel, the Board's side and the programmes panel by width and view, and notes each view's scroll place.
- `web/src/kept.ts` (new) keeps what the user chose in a view that isn't drawn, and reads it back on the phone only: the lane, opened strands, the "Coordinator started" note, Done's Show more, the programmes strip, and in Requests the opened card, its context fold, typed answer, folded groups, Decided and Not active.
- `docs/board.md`, "On the phone", says it.

## Validation

Headless Chrome, the built page of 1b915ec9 (before) and of this branch (after), the sample data of `braid board --demo` with its braids copied to 156, served by the script itself (`run/measure.mjs`; no board ran while measuring). Output: `run/check.log`, `run/time.log`.

Page elements, 360 x 720:

| View | Before | After |
| --- | --- | --- |
| Requests | 5213 | 709 |
| Board | 5213 | 4754 |

Medians of 3 runs, the versions in turns, Ryzen 9 5900X (24 logical CPUs) about 41 % busy over the run (33 to 65 % per run), Requests view:

| CPU slowed | | Before | After |
| --- | --- | --- | --- |
| 4x | long tasks around one refresh | 836 ms | 0 ms |
| 4x | long tasks from a tap to the reply (11 s: 5 s take-back, 6 s send) | 3205 ms (29 %) | 119 ms (1 %) |
| 4x | switch to the Board | 481 ms | 874 ms |
| 4x | switch to Requests | 415 ms | 160 ms |
| 6x | long tasks around one refresh | 1289 ms | 77 ms |
| 6x | long tasks from a tap to the reply | 5827 ms (53 %) | 551 ms (5 %) |
| 6x | switch to the Board | 1037 ms | 1919 ms |
| 6x | switch to Requests | 799 ms | 306 ms |

**Switching to the Board got slower**, by about 0.4 s at 4x and 0.9 s at 6x: the Board is now drawn when you open it, instead of on every refresh and second while hidden. It still draws all six lanes to show one (see For later items).

There and back kept the lane, the opened strands, the typed answer, the opened card and both scroll places. Resizing 360, 1280, 767, 768 px changed the layout without a reload. An answer tapped before switching away showed "sent" on return, as when staying. At 1280 px the page's markup is the same before and after, apart from the pace marks' clock-placed positions.

## Anything open

- 0217 (the page scrolls inside itself, PR #849) is not in `main`. The scroll place here is the window's (`window.scrollY`, `window.scrollTo` in `App`); whichever of the two merges second has to point it at 0217's scrolling element and check it again.
- A button's "busy" state (Queue, Unqueue and the like) is not kept: switching views and back while such an action is on its way shows the button enabled again.
- A typed-answer field that was open takes the focus again when you come back to Requests.

For later items:

- On the phone draw only the chosen lane, as with the views: the Board view still holds all six (4754 elements), which is what a switch to the Board, and a refresh on the Board, pay for.

Needs the user: none

## Impact

- components: the board page below 768 px: the view not chosen, and the programmes panel, are not in the page.
- docs: `docs/board.md`, "On the phone".

## Verified

- The type check passes: `braid gate` (`npm run typecheck`), exit 0.
- Element counts before and after: `run/check.log`.
- Long tasks and switch times: `run/time.log`.
- Lane, strands, typed answer, opened card and scroll kept; layout follows the width; the wide screen's markup unchanged; no page errors: `run/check.log`.
- `docs/board.md`: the new bullet under "On the phone".

## Assumed or not checked

- assumed: a real phone behaves as headless Chrome with a slowed CPU; no phone was used.
- not checked: the Board view's refresh and send before and after (the brief asks for the Requests view).
- not checked: keeping Done's Show more, the programmes strip, folded groups and Decided across a switch; they use the same `useKept` as the checked ones.
- inferred: the test suites still pass; none renders these components, and CI runs them.
- not measured: the noise of the same build against itself. The gaps in refresh and send are far larger than the spread between runs.
