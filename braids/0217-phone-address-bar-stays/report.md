# Report: On the phone the page scrolls inside itself, so the address bar stays put

## What changed

- Below 768 px the document no longer scrolls: `#root` is `height: 100dvh; overflow: clip` and the App's root element (`board-page`) scrolls (`web/src/index.css`). A wide screen is unchanged.
- The tap recording, `scrollSelf` and the guard count the inner area's scroll place (`web/src/waits.ts`, new `web/src/pageScroll.ts`).
- Back from the inbox or the metrics puts the board where it was; the browser does that for a document and not for an inner area (`useBoardPlace`, two lines in `App.tsx`).
- `docs/board.md`, "On a phone: the page scrolls inside itself" (and two sentences under "taking a tap back"); `docs/decisions.md`, "The phone page scrolls inside itself (0217)".

## Why

After the address bar hid and showed, Chrome on Android could draw the page about a row away from where it counted a touch. The bar moves only when the page itself scrolls. The cause is inferred, not reproduced.

## Not the implicit root scroller

The area fills the window exactly (360x720 at 0,0), so its size would not stop Chrome from treating it as the page. Its clipping parent does. From Chromium's `root_scroller_controller.cc` (`IsValidImplicit`, read at `ef3513af88f3`):

> "If any of the ancestors clip overflow, don't promote. Promoting a descendant of an overflow clip means it may not resize when the URL bar hides so we'd leave a portion of the page hidden/unreachable."

with `ancestor->ShouldClipOverflowAlongEitherAxis()` returning false for any ancestor but the document's view. `ImplicitRootScroller` is `{"Android": "stable"}` in `runtime_enabled_features.json5`. No Android SDK is on this computer: **whether the bar stays is to be seen on the user's phone.**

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
- Back from the inbox: 1500, before and after.
- Opening a question near the bottom scrolls its card into view (1088 to 1265, card bottom at 720), after.
- Tap recording, a real click on the same answer button at top 300: before and after `pageY=1234 scrollY=924 top=300.05 inner=720 vv=720`.
- Guard, after: a tap right after the buttons were pushed down by 60 px sent nothing; a tap 250 ms after an own scroll of the area was sent 5 s later, once.
- 1280x800: the document is 5391 px high and scrolls (500), `.board-page` is `overflow: visible; position: static`, `#root` doesn't clip.
- Type check: `npm run typecheck` exit 0.
- `test/board-tap.test.ts`: 17 tests, 17 pass in the last run, with the new "on the phone the scroll place is the inner area's". Two earlier runs failed one other test, "the board writes one line for a phone tap" (`fetch failed`, `ECONNRESET`, after 21 and 31 s); one run without the new test passed 16 of 16.

## Assumed or not checked

- Chrome on Android keeps the bar shown (inferred from the rule above; no emulator).
- The shifted taps come from the address bar (inferred, as in the brief).
- Pull to refresh and the on-screen keyboard (assumed unchanged in kind; not seen).
- The `ECONNRESET` above is flakiness of that server test (inferred: the server code is unchanged and it passes on the same tree); CI decides.
