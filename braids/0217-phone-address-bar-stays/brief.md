---
id: '0217'
title: "On the phone the page scrolls inside itself, so the address bar stays put"
status: Planned
labels: ["kind:story", "tier:S", "sprinter"]
dependencies: []
related: ['0208', '0215', '0204', '0209']
delivery: epic
---

## Goal

On the phone the board's controls are hit where they are shown, also after a lot of scrolling. Today, after some scrolling, every control on the page is hit about one row too low until the phone is locked and unlocked.

Expected size: about 120 lines in 5 files (inferred, not counted).

## Start here

- `web/src/App.tsx`, the root `min-h-screen` element, and the lane tabs with `sticky top-0`; `web/index.html`; `web/src/index.css`.
- Every use of the page's scroll place: `rg "scrollY|scrollTo|scrollIntoView|pageY" web/src`. `web/src/waits.ts` uses `window.scrollY` in `tapOf`, `scrollSelf` and `useGuard`.
- `docs/board.md`, "On a phone: taking a tap back".

## Why

- The user, 2026-12-28: "When scrolling around at some point everything gets shifted and not only the answer buttons but all the other controls, you have to click above them to to navigate to them. And if you lock the phone and unlock it becomes okay again."
- A known fault of Chrome on Android fits: Chromium issue 41397012, "Touch is sometimes offset by top-bar height" (title seen in a search result only, the issue itself not read). The address bar is 56 px high here, one answer row about 50 px.
- The board's recording fits too: the slipped tap of 2026-12-28 was recorded with a page height of 720 px, the height without the address bar. If the bar was on the screen at that moment, everything was drawn 56 px lower than Chrome counted, and the tap falls on the answer above, the one the user meant. Inferred: nobody saw whether the bar was showing.
- The bar hides and shows only when the page itself scrolls. A page that never scrolls as a whole, with an inner area that does, leaves the bar where it is, so the two can't get apart.

## Change

- Below 768 px only: the document doesn't scroll. One inner area holds the page and scrolls; its height follows the window (`dvh`).
- **Chrome may treat an inner area that exactly fills the window as the page itself and hide the bar again** (its implicit root scroller; from memory, check it in Chromium's documents). Make sure the area isn't taken for one, and say in the report how.
- What used the window's scroll place uses the inner area's on the phone: the sticky lane tabs, "scroll to the opened card", the guard for buttons that moved, the tap recording (`scrollY` stays the scroll place of what scrolls, `pageY` minus `scrollY` still gives the place in the window), and going back to where one was after closing a panel.
- Panels, dialogs and menus that are fixed to the window stay as they are, and the page behind them doesn't scroll.
- Pull to refresh and the keyboard over the answer field still work, or the report says what changed.
- A wide screen is unchanged.

## Already decided

- The PM's decision, easy to undo: remove the trigger instead of correcting tap places, because the page can't tell when it is shifted.
- 0215 (On the phone one tap never sends an answer) is built separately and changes `src/board/tap.ts`, `WaitCard` in `web/src/Close.tsx` and parts of `web/src/waits.ts`. Keep the edits in `waits.ts` to the scroll place. 0204 (Board clicks are instant and never lost) changes `web/src/App.tsx`; don't move or reformat code there.

## Out of scope

- A new look for the phone page, and the app without an address bar (0209, Braid on the phone as an app).
- Removing 0208's safety net.

## Completion

- [x] At 360 x 720 and 360 x 664 the document itself never scrolls on any view of the phone layout, while the content does to its end.
  Proof: measured in a browser run: the document's scroll place stays 0 and its height equals the window's, on the Requests view, each lane, a long request, a braid's panel and the settings.
- [x] The inner area isn't taken for the page by Chrome on Android.
  Proof: the rule quoted from Chromium's documents or source, and the measured sizes that break it. If an Android emulator with Chrome is already on this computer, the bar stays while scrolling there; install nothing. Otherwise the report says "to be seen on the user's phone".
- [x] Opening, closing, going back and the sticky tabs behave as before.
  Proof: the browser run, before and after.
- [x] The guard for moved buttons and the tap recording give the same numbers for the same place on the screen as before.
  Proof: tests for the scroll place, or the browser run with the log line.
- [x] A wide screen scrolls as before.
  Proof: the browser run at 1280 px.
- [x] `docs/board.md` says that the phone page scrolls inside itself and why, and `docs/decisions.md` has the reason.
  Proof: the passages are named in the report.

## Plan

1. Measure the page before the change on a demo board (spare port, scratch home) at 360x720, 360x664 and 1280.
2. Below 768 px: `#root` is `height: 100dvh; overflow: clip`; the App's root element (class `board-page`) is the one area that scrolls. Chrome promotes no scroller whose ancestor clips, so it isn't taken for the page.
3. `waits.ts`: one `scrolled()` (window plus the area) for `scrollY`, `pageY`, `scrollSelf` and `useGuard`, with a test.
4. Measure again; update `docs/board.md` and `docs/decisions.md`.
