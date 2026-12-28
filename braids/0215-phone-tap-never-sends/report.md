# 0215: on the phone one tap never sends an answer

On the phone a tapped option, Dismiss or Acknowledge now only picks. A confirm card shows what will go out, with **Send** above **Change**. Nothing but Send sends it. A wide screen is unchanged.

**The unseen countdown card** (the user: "on the phone I don't see this anywhere: I only experience the paus"): in the Questions panel the card was never drawn for a real request. The pick is kept under the request's name (`project/handle`), but `web/src/Questions.tsx` looked it up under its code (`project/code`). The two are equal only on requests without words, as in 0208's test sample and most demo samples, so both hid it. Fixed with the same `clickKey` as 0204's branches have; the test sample now has a code that differs from the name.

**When a tap counts** (answers, Dismiss, Acknowledge and Send): the finger must have gone down at least 400 ms after the button appeared or last moved. The time is the touch's own, so a busy page that hears it late changes nothing; a click with no finger (the keyboard) is counted from the click, as before.

Docs: `docs/board.md` ("On a phone: one tap never sends", with "Reading a slip"; the two answering paragraphs), `docs/decisions.md` ("One tap never sends on the phone (0215)"), `docs/getting-started.md` and `README.md` (one sentence each).

A board page already open on the phone keeps the old countdown until it is reloaded.

One more change in behaviour: the lines about closed requests at the bottom of the window stay hidden while any pick waits, as before, but a pick can now wait without limit.

| 360 x 720 | 360 x 664 |
|---|---|
| ![Confirm card](screens/confirm-360x720.png) | ![Confirm card](screens/confirm-360x664.png) |

Far down a list of 43 requests, CPU slowed 4x:

| 360 x 720 | 360 x 664 |
|---|---|
| ![Card far down the list](screens/scrolled-360x720-2100.png) | ![Card far down the list](screens/scrolled-360x664-2100.png) |

## The time box: met within 0.7 s on demo data

The user narrowed the box to demo data with the CPU slowed 4x (fresh-violin-4t8c). The limit was then raised from 0.5 s to 0.7 s (rainy-acorn-4em3, the PM: about 0.6 s is good enough for now, as the user said), **after** these taps were measured: on the merged code before the double-tap fix, 3 of 30 taps took 506, 525 and 639 ms, the other 27 took 214 to 498 ms (CPU load 68 to 79 %).

In the last run, on the code as it is now, the six taps took 260 to 383 ms. The data was the demo board with one request given words and 40 copies of it added. **This branch is not measured on real data.** On a copy of the real board's data, with only the lookups fixed, the PM's agent saw 0.6 s at 4x and 1.5 s at 6x. The slow drawing is 0218's (On the phone only the view you look at is drawn), and the rest is 0204's (Board clicks are instant and never lost).

| Window | Scroll (px) | Card, top to bottom | Send, top to bottom | Visible after |
|---|---|---|---|---|
| 360 x 664 | 1279 | 302 to 566 | 400 to 472 | 351 ms |
| 360 x 664 | 1968 | 302 to 566 | 400 to 472 | 260 ms |
| 360 x 664 | 2580 | 303 to 567 | 401 to 473 | 312 ms |
| 360 x 720 | 1223 | 358 to 622 | 456 to 528 | 343 ms |
| 360 x 720 | 1912 | 358 to 622 | 456 to 528 | 383 ms |
| 360 x 720 | 2524 | 359 to 623 | 457 to 529 | 331 ms |

## Verified

- Tests that fail before the change: with `src` and `web` from before, 9 of the then 17 tests of `test/board-tap.test.ts` failed (the pick, Send, Change, hidden page and card tests); with the change and `main` merged in, all 22 pass (21 of this branch and one of 0217).
- The guard on Send: with `guard.allows()` and the guard's `ref` and `onPointerDown` taken off Send, "Send takes no tap just after the card appeared" fails; with them it passes.
- The stopped card: with the old `keyOf(q)` lookups in `Questions.tsx`, "a request closed elsewhere while its pick waits stays in the panel" fails; with the fix it passes.
- The double tap: the 400 ms were counted to the click, so a touch begun 331 to 389 ms after the card sent (measured in the browser on the code before the fix; its click came at 406 to 458 ms). "the 400 ms are counted to where the finger went down" fails on that code and passes now.
- The lookup fix: with the old `Questions.tsx` and the new test sample, "a pick shows what will go out, not sent, with Send above Change" fails; with the fix it passes.
- Browser run on the merged code (`run/phone-check.mjs`, which now scrolls the area 0217 made the scroller, headless Chrome with touch emulation, demo data, a stand-in `answer` action that records what arrives), at 360 x 720 and 360 x 664; everything below passed:
  - nothing sent after 8 s, with the page hidden, shown again and reloaded;
  - a double tap on an answer (pauses of 0, 100, 200 and 250 ms, also with the second tap aimed at Send) sent nothing;
  - second touches on Send about 340 and 390 ms after the card appeared, timed in the page, at normal speed and with the CPU slowed 4x, and a double tap with a 250 ms pause at 4x: every touch began 313 to 385 ms after the card (their clicks came at 376 to 441 ms) and none sent;
  - Send tapped twice sent `B` once, with the numbers of the tap that picked;
  - Send 72 px high and 286 wide, Change 56 px high, 24 px between; at 720 Send 345 to 417 and Change 441 to 497, at 664 Send 317 to 389 and Change 413 to 469;
  - a tap 56 px below Send's middle sent nothing. It fell in the gap, 4 px above Change, and Chrome's touch adjustment gave it to Change;
  - 20 taps from Change's top to 56 px below its bottom sent nothing.
- A wide screen (1400 x 900): one click sent once, in the browser run and in the test "on a wide screen a click sends at once, as before".
- Gate: `braid gate` (`npm run typecheck`) exit 0.

## Assumed or not checked

- not checked: a real phone.
- not checked: the 0.5 s on real data with this branch (above).
- not checked: the confirm card on a board card's request box in a browser; a test renders it.
- not checked: hiding the page for real (another app, a locked screen); the browser run and a test fire the page's events.
- assumed: the recording's line for Change needs no change; the server's line and its test are the same as before.
- Seen once or twice, not traced: locally "the board writes one line for a phone tap" failed with `ECONNRESET` in some runs (also the version of the test from before this change) and passed in others; it takes 20 to 30 s. The last full run of the file passed.

For later items:
- `test/board-tap.test.ts`'s card tests fail with `Cannot read properties of null (reading 'useState')` when node runs them from a path with a lowercase drive letter (`c:\...`): the test's bundle then holds React twice (measured: 4 copies of `useState` in the bundle from `c:`, 2 from `C:`). It was so before this change; CI does not see it. The test could write its paths as the file system has them.
- A test fixture or demo sample whose code differs from its name would catch this kind of mix-up elsewhere; most demo requests have them equal.

Needs the user: none

## Impact

- components: the board's page on the phone (Questions panel and a card's request box); the request lookup in the panel.
- docs: the passages named above.
- client communication: the user answers on the phone with two taps now.
