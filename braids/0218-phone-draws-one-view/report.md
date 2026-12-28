# 0218: On the phone only the view you look at is drawn

## What changed and why

Below 768 px only the chosen view (Requests or Board) is in the page, so a refresh or a send no longer redraws the hidden one. The desktop-only programmes panel isn't drawn on the phone either. A wide screen is unchanged.

- `web/src/App.tsx` draws the Questions panel, the Board's side and the programmes panel by width and view, and notes each view's scroll place (of `.board-page`, the area that scrolls on the phone since 0217, through `web/src/pageScroll.ts`).
- `web/src/kept.ts` (new) keeps what the user chose in a view that leaves the page, and reads it back when the view or the width draws it again, on a wide screen too: the lane, opened strands, Done's Show more, the programmes strip, and in Requests the opened card, its context fold, typed answer, folded groups, Decided and Not active. A card the user closes and reopens starts fresh, as before. A send that ends after a switch still opens the next question.
- `web/src/flight.ts` (new) keeps what Plan it, Merge and Decided's Retry are doing outside the button, with their errors: the new button stays busy or "Coordinator started", and can't send a second time.
- `docs/board.md`, "On the phone", says it.

## Validation

Headless Chrome, the built page of `main` at f7aa14b7, with 0217 (before), and of this branch with it merged (after), the sample data of `braid board --demo` with its braids copied to 156, served by the script itself (`run/measure.mjs`; no board ran while measuring). Output: `run/check.log`, `run/time.log`.

Page elements, 360 x 720:

| View | Before | After |
| --- | --- | --- |
| Requests | 5209 | 705 |
| Board | 5209 | 4750 |

The timings are from 37c61a46, against 1b915ec9, and were not repeated after the fix round or the merge of 0217. Medians of 3 runs, the versions in turns, Ryzen 9 5900X (24 logical CPUs) about 41 % busy over the run (33 to 65 % per run), Requests view:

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

There and back kept the lane, the opened strands, the typed answer, the opened card and both scroll places. Resizing 360, 1280, 767, 768 px changed the layout without a reload. An answer tapped before switching away showed "sent" on return, as when staying. A typed answer and opened strands survive a width change that draws their view again. Plan it, Merge and Retry each posted once when pressed again after a switch (`run/faults.log`: the same as `main`; at 37c61a46 each posted twice). At 360 x 720 and 360 x 664 each view kept its scroll place across a switch and across the inbox and Back; the document never scrolled, and the one scroller that fills the window, `.board-page`, was still clipped by `#root` after a swap in either direction, which is 0217's rule against Chrome taking it for the page (`run/scroll.log`). A view you open for the first time starts at the place you are at, as before. At 1280 px the page's markup is the same before and after, apart from the pace marks' clock-placed positions.

## Anything open

- The other buttons (Queue, Unqueue, Drop and the like) still lose their "busy" state on a switch: pressed again, the command refuses the second time and the refusal shows as a toast.
- "Coordinator started" goes once a read of the board gives the button's own reason, or after 15 minutes. Retry's "Sent" now stays beside its request until the next press or a reload.
- A failed Plan it or Merge stays in its dialog until you close the dialog, so one that failed after you left shows when you open it again.
- Size: the product code grew by about 110 lines net (about 180 added, 70 removed) in 6 files, against about 60 expected.
- A typed-answer field that was open takes the focus again when you come back to Requests.

For later items:

- On the phone draw only the chosen lane, as with the views: the Board view still holds all six (4754 elements), which is what a switch to the Board, and a refresh on the Board, pay for.

Needs the user: none

## Impact

- components: the board page below 768 px: the view not chosen, and the programmes panel, are not in the page.
- docs: `docs/board.md`, "On the phone".

## Verified

- The type check passes: `braid gate` (`npm run typecheck`), exit 0.
- Element counts before and after, on the code with 0217 merged: `run/check.log`.
- Scroll places, the still document and the clipped scroller at both heights, with 0217 merged: `run/scroll.log`.
- A typed answer and strands across a width change, a card reopened on wide, one post each for Plan it, Merge and Retry, and the next question after a switch: `run/faults.log` (`main` at f7aa14b7, the code with it merged, and 37c61a46).
- Long tasks and switch times, at 37c61a46: `run/time.log`.
- Lane, strands, typed answer, opened card and scroll kept; layout follows the width; the wide screen's markup unchanged; no page errors, on the code with 0217 merged: `run/check.log`.
- `docs/board.md`: the new bullet under "On the phone".
- A failing Plan it, Merge and Retry: run by the reviewer on the built page at ffa6b25f and passed, the button freed, the error shown, one post per press ([review](https://github.com/exones/braid/pull/851#issuecomment-8164182723)).

## Assumed or not checked

- assumed: a real phone behaves as headless Chrome with a slowed CPU; no phone was used, so Chrome on Android keeping its address bar after a view switch is not seen (0217's rule is what was checked).
- not checked: the Board view's refresh and send before and after (the brief asks for the Requests view).
- not checked: keeping Done's Show more, the programmes strip and folded groups across a switch; they use the same `useKept` as the checked ones.
- inferred: the timings hold at the final code; the fix round adds a small store read per card and draws nothing more.
- inferred: the test suites still pass; none renders these components, and CI runs them.
- not measured: the noise of the same build against itself. The gaps in refresh and send are far larger than the spread between runs.
