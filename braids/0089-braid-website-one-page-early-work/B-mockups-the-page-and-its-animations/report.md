# 0089/B: the mockups (a proposal, waiting for the user's review)

Context: the user picked direction A, Ledger, in light and dark (ancient-kitten-0coy). These are the mockups of the whole website and of its four animations, to review before anything is built.

## What changed

- `design/site-mockups/page.html`: the whole page, six sections, in Ledger. The animations step through their key frames; there is no tweening.
- `design/site-mockups/frames.html`: every key frame with a caption and what moves, the main animation's reduced-motion still, and the states of the theme switch.
- PNG renders: `page-desktop-light.png`, `page-desktop-dark.png` (1280 px), `page-phone-light.png`, `page-phone-dark.png` (390 px), `frames-main.png`, `frames-scenes.png`, `switch.png`.
- `design/site-mockups/README.md`: the files, the Ledger colours, contrast and typefaces. `ledger.css`, `stages.js`, `theme.js` draw both pages.
- The board pictures are `docs/images/board.png` and `board-phone.png`, from the demo board.
- Removed: `directions.html`, its PNGs and the fonts of the other two directions. `page.html` supersedes it; the three directions are at `b809e4ff`.

## The user's additions

- Theme switch ("Switch would be nice"): the page follows the system; a three-way switch in the header (system, light, dark) overrides it and is remembered. Three-way, so a visitor can go back to following the system. Without script it is hidden.
- Early preview ("for the site let's be honest that it's an early preview"): an "Early preview" badge above the headline and a note under the sub-headline. No claim of stability or production readiness was found on the page.

## Copy that departs from the approved skeleton

Because of the early-preview request:

| Where | Skeleton | Mockup |
| --- | --- | --- |
| Top, small line | "braid · early work" | badge "Early preview", then "braid" |
| Top, new note | none | "This is an early preview. It works, and its author uses it daily. Expect rough edges and changes. You install it from the repository: there is no npm release of it yet." |
| Top, under the install command | "Not on npm yet. The `@exones/braid` package there is an older CLI, so don't `npm install` it." | "The `@exones/braid` package on npm is an older CLI, so don't `npm install` it." |
| What it isn't | "Not finished. This is early work: expect rough edges and changes." | "Not finished. This is an early preview: expect rough edges and changes." |
| Footer | "braid is early work, planned and built with braid." | "braid is an early preview, planned and built with braid." |

Because of the PR 419 review's polish notes (for the user to confirm):

| Where | Skeleton | Mockup |
| --- | --- | --- |
| "Reviews and merges" card (second sentence on) and "Not a fixed process" | "You choose: merge every pull request into `main` yourself (one line in `AGENTS.md` keeps `main` yours), or let the programme manager run free: it merges after review, green CI and its own live check." | "A programme manager runs free: it merges after review, green CI and its own live check. Or keep `main` yours with one line in `AGENTS.md`, and merge every pull request into it yourself." |
| Under the main animation | "Or keep `main` yours, and merge it yourself." | "Or keep `main` yours, and do the merges yourself." |

## Animation changes since the skeleton

- The last 2 seconds of the main animation were crowded: 0042/B now ticks done in row 5 and 0042/C in row 6, while the question waits. Row 7 keeps the answer, the live check, the merge and 0044. Timings are unchanged.
- With reduced motion the main animation is one still, marked 1 to 7, showing the moment the question is open (row 5); the merge is told only in the list. The three scenes are strips of numbered frames.

## Validation

- Headless Chrome, 1280 and 390 px, light and dark: no broken image, no script error, no request other than local files, no horizontal scroll, no text spilling out of a box.
- Switch: follows the system by default, a choice survives a reload, "system" removes it; with script off the switch is hidden and a dark system still gives the dark page. The animations advance.
- The page's text was compared with the 72 quoted strings of the skeleton; those not found are the changed lines above and notes that were never page copy.
- Contrast: every text and background pair of the palette passes AA; the lowest is 4.7:1 (violet on a card, dark). Table in the mockups' README.
- Gate: `npm run verify` on Windows, rerun for step 2, exited 1 after about 21 minutes: 993 tests, 991 passed, 1 skipped, 1 failed, a lock-timing test in `test/requests.test.ts` ("the board's asynchronous wait outlasts a moving lock queue too": "q is locked"). That file alone then passed 26 of 26. `test/reviews.test.ts`, which failed in step 1, passed this time. This change touches no product code. The Completion box stays unticked; CI runs the same gate on the PR.
- CI on `b809e4ff` (step 1): `verify` passed on Ubuntu and Windows.

## Docs

None affected: nothing under `docs` in `BRAID.md` describes the website. The mockups have their own README.

## Open

- Completion boxes: the directions box was met at `b809e4ff` (the file is removed now, the pick is in the log). The verdicts box waits for the user's review of the mockups.
- The user's review.
- The board pictures stay light in the dark page: the board has no dark theme.
- On a phone the wide desktop board picture is too small to read; it shows the shape only.
- The "GitHub" and "Getting started" links in the mockup are placeholders.
- Size: about 1,100 changed lines in the PR, above the brief's "about 600 lines".

For later items:

- 0089/C builds the switch (the few lines of `theme.js`, loaded in the head) and takes the copy from the approved mockup where it differs from the skeleton.
- 0089/C: the two board pictures are 376 KB as they are, over the skeleton's 300 KB budget; compress them.
- 0089/E: if the docs describe the site, say it keeps the theme choice in `localStorage` (no cookie).

Needs the user: none beyond the review the brief asks for.
