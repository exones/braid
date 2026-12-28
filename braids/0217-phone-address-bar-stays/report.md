# Report: On the phone the page scrolls inside itself, so the address bar stays put

## What changed

- Below 768 px the document no longer scrolls: `#root` is `height: 100dvh; overflow: clip` and the App's root element (`board-page`) scrolls (`web/src/index.css`). A wide screen is unchanged.
- The tap recording, `scrollSelf` and the guard count the inner area's scroll place (`web/src/waits.ts`, new `web/src/pageScroll.ts`).
- Back and Forward put the area where that page was left (board, inbox, each metrics view); the browser does that for a document and not for an inner area (`useKeptPlace`, by the Navigation API; without it the place stays as it is).
- The full-screen limits panel scrolls inside a box that clips (`web/src/Limits.tsx`, review round 1): with the document no longer overflowing, Chrome could have taken the panel for the page.
- `docs/board.md`, "On a phone: the page scrolls inside itself" (and two sentences under "taking a tap back"); `docs/decisions.md`, "The phone page scrolls inside itself (0217)".

## Why

After the address bar hid and showed, Chrome on Android could draw the page about a row away from where it counted a touch. The bar moves only when the page itself scrolls. The cause is inferred, not reproduced.

## Not the implicit root scroller

The area fills the window exactly (360x720 at 0,0), so its size would not stop Chrome from treating it as the page. Its clipping parent does. From Chromium's `root_scroller_controller.cc` (`IsValidImplicit`, read at `ef3513af88f3`):

> "If any of the ancestors clip overflow, don't promote. Promoting a descendant of an overflow clip means it may not resize when the URL bar hides so we'd leave a portion of the page hidden/unreachable."

with `ancestor->ShouldClipOverflowAlongEitherAxis()` returning false for any ancestor but the document's view. `ImplicitRootScroller` is `{"Android": "stable"}` in `runtime_enabled_features.json5`. No Android SDK is on this computer: **whether the bar stays is to be seen on the user's phone.**

## Scan for other scrollers that fill the window

At 360x720, every element with `overflow: auto` or `scroll` whose padding box is the window, with no containing block that clips. Before the round-1 fix the one hit was the limits panel (4037/720). Opened: the Requests and Board views, a braid's panel (brief, report, log, requests), a programme's details, the autonomy, snooze and projects sheets, the Hold all and Promote dialogs, the T3 popover, the five filter menus, the inbox and the metrics. All others are clipped (`.board-page` by `#root`) or don't fill the window. Not opened: the card dialogs (Hold, Go, Drop), which are centred and at most 92vw or 94vw wide by their classes, so they can't fill it. After the fix the limits panel's scroller is clipped by the panel.

## What behaves differently on the phone

- The address bar stays shown, so the page has 56 px less than with it hidden.
- A reload (also one Chrome does after dropping a background tab) starts at the top instead of the old scroll place.
- Pull to refresh and the keyboard over the answer field are not seen: an emulated desktop tab has neither. Nothing was set to change them (no `overscroll-behavior`, the viewport tag is as it was).

## For later items: none

## Needs the user: none

## Impact

- components: the board page's phone layout: the scrolling element, the tap recording's `pageY`/`scrollY` (same values, taken from the inner area), back from inbox and metrics.
- docs: `docs/board.md` and `docs/decisions.md`.

## Verified

Browser runs: the T3 preview on `braid board --demo` on port 8931 with a scratch home, before (the branch at 07285115) and after.

- The document doesn't scroll and the content reaches its end: log `Measured:` 2026-12-28. At 360x720, before: document 3003 to 4883 px high; after: 720, `scrollY` 0, and the area scrolls to its end (Needs you `720/4882@4163`). Same at 360x664. Views: Requests, a long request (720), the six lanes, a braid's panel, inbox, metrics, the limits panel (the board's settings).
- Sticky lane tabs: top 0 when scrolled to the end, before and after (Done, too short to scroll that far, 448 before and after at 720).
- A braid's panel: scroll place 1500 before opening, while open and after closing; a 3000 px wheel scroll over the open panel left the page where it was (100).
- Back, main's page (07285115) and after, the same numbers: board after the inbox 1500; the inbox after the board 500; one metrics view after another 250 (all 360x720).
- Limits panel after the fix, 360x720: outer `overflow: clip`, the inner box scrolls 3317+720 = 4037 to its last line, ✕ closes it. At 1280 the panel is as before (`overflow: auto`, the inner box `display: contents`).
- Opening a question near the bottom scrolls its card into view (1088 to 1265, card bottom at 720), after.
- Tap recording, a real click on the same answer button at top 300: before and after `pageY=1234 scrollY=924 top=300.05 inner=720 vv=720`.
- Guard, after: a tap right after the buttons were pushed down by 60 px sent nothing; a tap 250 ms after an own scroll of the area was sent 5 s later, once.
- 1280x800: the document is 5391 px high and scrolls (500), `.board-page` is `overflow: visible; position: static`, `#root` doesn't clip.
- Type check: `npm run typecheck` exit 0.
- `test/board-tap.test.ts`: the new "on the phone the scroll place is the inner area's" passes. One other test in it, "the board writes one line for a phone tap", is unsteady here: it failed with `fetch failed` / `ECONNRESET` after 21 to 31 s in three runs (the last one among them) and passed in two (17/17, and 16/16 without the new test).

## Assumed or not checked

- Chrome on Android keeps the bar shown (inferred from the rule above; no emulator).
- The shifted taps come from the address bar (inferred, as in the brief).
- Pull to refresh and the on-screen keyboard (assumed unchanged in kind; not seen).
- The `ECONNRESET` above is flakiness of that server test (inferred: the server code is unchanged and it has passed on the same server code); CI decides.
