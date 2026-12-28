# 0200 report: a programme's hold shows on its card

## What changed and why

The banners above the lanes, one per held programme, filled the whole first screen of a phone. They are gone.

- A held programme's card says since when, by whom, the words and what it waits for. Words and "waits for" are cut to two lines; a click or tap shows them all.
- Where a running programme's card has Hold, a held one has **Start** (▶, "Start: end the hold of <programme>"). It asks "Start <programme>?" with the same rows the banner's Release had and sends the same `go { programme }`. The card says "Starting…" while it is under way. A finished programme has neither button.
- The programme's details show the hold and the same button near the top.
- On a phone there is no programme card (the panel is hidden), so a held programme's entry in the Programmes strip has the hold and Start. A running one gets no new Hold button there; it is in its details.
- The Hold all banner, the unreadable hold file's banner, braid cards' marks, "Continue how?", the Queued headings and the commands' names are unchanged. No server or data change.

## Pictures

Made-up programmes of the demo board. Before and after at desktop and phone width: `pictures/before-desktop.png`, `pictures/after-desktop.png`, `pictures/before-phone.png`, `pictures/after-phone.png`. The card with long words: `pictures/after-card-cut.png`, `pictures/after-card-open.png`. Also the phone's strip and details (`pictures/after-phone-programmes.png`, `pictures/after-phone-details.png`) and Start's question (`pictures/after-start-question.png`).

## Docs checked

- `README.md`: named the banner; updated.
- `docs/board.md`: "The banner" rewritten as "A held programme's card"; two pictures that showed banners retaken from `braid board --demo` (100 and 174) with their alt texts.
- `docs/decisions.md` D0180.9 and `docs/decisions-history.md` (former wording and a dated line): updated.
- `docs/getting-started.md`, `docs/cli.md`, `docs/autonomy.md`, `docs/development.md`, `docs/braids-format.md`, `docs/npm-distribution.md`, the CLI's help text: none affected (no mention of the banners).
- `docs/roadmap.md`: its line on 0180/B mentions the banner as what that strand built; left as history.

For later items: none

Needs the user: none

## Impact

- components: the board page only (`web/src/Hold.tsx`, `web/src/App.tsx`). A held programme is started from its card, its details or the phone's Programmes strip instead of a banner.
- docs: `README.md`, `docs/board.md` with two pictures, D0180.9.
- client communication: the board's users find Start on the programme's card; README says so.

## Verified

- The page builds, before and after: `npm run build` and `npx vite build` of the `origin/main`-merged tree both succeeded.
- The layout in the pictures, at 1440×900 and 390×844, on the demo board with four held programmes (headless Edge): `pictures/`.
- CI's full suite: see the PR's checks at the final head (not waited for by the worker).

## Assumed or not checked

- assumed: type check and tests pass; none ran here (this computer's rule), CI runs them.
- assumed: clicking the words expands them and Start's confirmation sends the release in a real browser; the pictures click the words and open the question, nothing was sent. The request body is pinned by a test of `startQuestion`.
- not checked: the "Starting…" line during a real request (a test renders it from the same store).
- not checked: a real phone, and the running board (not touched).
