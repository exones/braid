# 0089/B: the approved mockups

Context: the mockups of the braid website, approved by the user (polite-forest-v8ip: "A: approved, go build the first version"), with the one row they added. 0089/C builds from them.

## What changed

- `design/site-mockups/page.html`, top to bottom: header with the theme switch; a calm hero (badge, headline, one line, two buttons); "Already use Claude Code or T3 Code?"; "Discipline, built in."; "A day with braid" in seven rows; "Try the early preview"; "Your agents, your keys, your machine."; footer. Ledger, light and dark.
- `design/site-mockups/crops/`: crops of `braid board --demo` at phone width. Two rows loop: the push (two frames) and the question (three).
- `design/site-mockups/frames.html` and `frames.png`: the key frames of the two loops with captions, and the switch states.
- Renders: `page-desktop-light.png`, `page-desktop-dark.png`, `page-phone-light.png`, `page-phone-dark.png`.
- `design/site-mockups/README.md`: files, crops, colours, contrast, typefaces.
- Earlier steps are in history: the three directions at `b809e4ff`, the diagram mockups at `d90c1319`.

## The row added with the approval

"When something stops": "An agent just stopped and nobody noticed." The board notices: with nothing running or asked it waits ten minutes and tells the agent in charge to go on; if it is still stopped ten minutes later you see it on the board, so nothing silently stops. Footnote: while `braid board` runs; paused and held work is left alone.

- Crop: `stalled.png`, the demo board's programme card "Stalled: the PM stopped and none of its braids is running". Above it, set in HTML, the nudge message the board sends a programme manager (`src/board/nudge.ts`).
- Narrower than "an agent that is stuck": the board nudges the coordinator or programme manager, and only when nothing is running (`docs/board.md`, "Broke"), so an agent still running but going nowhere is not covered and the page doesn't say so. The demo has no card in the "stalled after a nudge" state.

## Decisions recorded

- Direction: Ledger, light and dark (ancient-kitten-0coy), with a theme switch ("Switch would be nice"): three-way, hidden without script.
- "Early preview" near the top ("for the site let's be honest that it's an early preview"); no claim of stability.
- The checkerboard of real board crops instead of diagrams, told as the visitor's day (busy-tiger-llo6), with the comparison with Claude Code and T3 Code and the discipline block.
- Mockups approved, plus the nudge row (polite-forest-v8ip).
- No main animation (sleepy-magnet-i08y, A).
- The discipline heading "Discipline, built in." with "Your agents work like a well-run team." (green-forest-675k, A).
- Plain CSS, no GSAP (windy-lion-8zl1, B).

## Copy

The page's text is the approved copy. It departs from 0089/A's `skeleton.md` almost everywhere; `page.html` is the source. Two claims are narrower than asked, to stay true: small changes get no independent review, and T3 Code resumes after a usage limit on its own, so braid is credited with pausing before the limit.

## Validation

- Headless Chrome, 1280 and 390 px, light and dark: no broken image, script error, request other than local files, horizontal scroll or text spilling out of a box.
- The loops advance; a theme choice survives a reload; without script the switch is hidden and every frame shows.
- Gate: `npm run verify` on Windows passed: 993 tests, 992 passed, 1 skipped, none failed (about 18 minutes). Two earlier runs in this strand each had one flaky test (`reviews.test.ts`, `requests.test.ts`), which passed alone.

## Docs

None affected: nothing under `docs` in `BRAID.md` describes the website.

## Open

Nothing for this strand.

For later items:

- 0089/C: the moving crops are CSS animations (keyframes, a short rest, a Pause control, off with reduced motion); no GSAP, no third-party script. `moving.js` only mocks the loops. No main animation. The discipline heading is "Discipline, built in.".
- 0089/C: the crops are 630 KB of PNG against the skeleton's 300 KB for pictures; compress them (WebP) or crop tighter.
- 0089/C: retake `lanes.png`, `review.png` and `limit-card.png` once 0086 (Held lane, collapsing lanes) is on `main`, and check `requests.png`; if 0086 merges later, new pictures are a leftover.
- 0089/C: a script that retakes the crops from the demo board would make that cheap; this strand's capture script is scratch and not committed.
- 0089/C: on the dark page the crops stay light, because the board has no dark theme.

Needs the user: none.
