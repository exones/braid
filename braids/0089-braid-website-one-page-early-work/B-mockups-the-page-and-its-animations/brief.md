---
id: '0089/B'
title: "Mockups: the page and its animations"
status: To Do
labels: ["kind:task", "tier:S", "ui"]
dependencies: ['0089/A']
order: 20
---

## Goal

First a design direction for the user to pick (colours and typography), then mockups of the braid website from the approved skeleton (0089/A) in the picked direction, for the user to review before anything is built: the whole page at desktop and phone width, in light and dark, and the key frames of each of the four animations, on made-up data. Converge loop at both steps: the worker stops with the directions, then with the mockups; nothing is built before the user approves.

Expected size: about 600 lines in 4 to 8 files (HTML and SVG), plus a few PNG renders.

## Start here

- 0089/A's `skeleton.md` and its log: the approved structure, copy, logline and storyboards, and the user's verdicts.
- `design/README.md`, `design/tokens/colors.css`, `design/logo/svg/`, `design/icons/`: the brand.
- `docs/images/board.png`, `docs/images/board-phone.png` and `braid board --demo` (docs/board.md): the source of the board pictures.

## Change

- Step 1, design direction, `design/site-mockups/directions.html` and PNGs of it: 2 or 3 distinct directions side by side, each with a name and a one-line mood; a colour palette for light and dark with hex values and the contrast of each text and background pair checked (WCAG AA at least); the typefaces, self-hosted or system fonts only, nothing loaded from another host, each with its licence named; and in each direction a sample of the hero (the logline and the sub-headline) and one board card. The brand in `design/` (Ledger Navy, Strand Violet, the strand symbol) is the starting point; at least one direction stays close to it. Stop there with a draft PR; the user picks.
- Step 2, after the pick:
- `design/site-mockups/`: a static HTML mockup of the page (one file is fine), the key frames of each animation side by side as stills with a caption per frame (what moves next), and PNG renders of the page at desktop and phone width, light and dark, for the PR and the chat.
- The board and phone pictures as they would sit on the page, from `braid board --demo` or `docs/images/`, never the user's real board.
- The item's log: each verdict of the user.
- Added by the user with the pick ("Switch would be nice"): the page follows the system theme by default; a small light/dark switch in the header overrides it and the choice is remembered (localStorage, in the build); with no script the system setting still applies. Drawn in the mockups in both themes, desktop and phone.
- Added by the user ("for the site let's be honest that it's an early preview"): "Early preview" by the headline, one short note on what it means (it works and the author uses it daily; rough edges and changes; install from the repository, no npm release yet), and no claim of stability or production readiness on the page.
- The user's verdict on the mockups (busy-tiger-llo6, in full in `braid decisions 0089/B`): a calm hero (badge, headline, one short line, two buttons), with the preview note, Git line and install further down; the diagram scenes and the T3-and-board picture replaced by alternating rows of a short text and a zoomed-in crop of the real board (demo data), told from the visitor's side as their day with braid; whether one main animation stays is the worker's proposal, the user's decision; Ledger, the switch, the early preview, the merge copy, GSAP and looping with Pause stand.
- Added by the user: "it should be very clear what it gives to the user compared to just working with Claude Code or with T3": a fair before and after, early on.
- Added by the user: braid "introduces discipline and makes a stable development framework": a visible place with a real crop, heading "Discipline, built in.", line "Your agents work like a well-run team.", without "stable" or any claim about braid's maturity.

## Already decided

- Everything in the braid's "Already decided", and the skeleton the user approved.
- Mockups are drafts: they may use placeholder pictures; the motion is described per frame, and one animation may be shown moving as a sample if it helps the user judge.
- Converge loop as in 0089/A: the worker opens a draft PR with the renders, stops with it as a proposal, applies each verdict; when the user approves, the PR is made ready.

## Out of scope

- `site/`, the finished animations, the Pages workflow; `web/`, `docs/board.md`.

## Completion

- [x] `design/site-mockups/directions.html` shows 2 or 3 directions (name, mood, light and dark palette with hex and checked contrast, typefaces with licences, a hero and a board card each), and the user's pick is in the log
- [ ] `design/site-mockups/` shows the whole page, in the picked direction,, desktop and phone width, light and dark, with the approved copy
- [ ] Each of the four animations has its key frames as stills with a caption per frame
- [x] The board pictures come from the demo board or `docs/images/`
- [ ] The user's verdicts are in the item's log, and the mockups match the last one
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
- [x] The gate command from BRAID.md passes
- [x] report.md written: what changed, why, validation, anything open

## Plan

Step 1 (done): three directions; the user picked A, Ledger, light and dark (ancient-kitten-0coy).

Step 2:
1. `design/site-mockups/page.html` (the whole page, approved copy), `frames.html` (every key frame with a caption, and the main animation's reduced-motion still), sharing `ledger.css` and `stages.js` (draws a frame), so both show the same drawings. The page also steps through the frames, as a sample of the rhythm.
2. Board pictures from `docs/images/`. PNGs: page at 1280 and 390 px, light and dark; the frame sheets.
3. Reviewer polish from PR 419: spread the main animation's last 2 s; the merge copy; say which state the reduced-motion still shows.
4. Remove `directions.html`, its PNGs and the unpicked fonts; `design/site-mockups/README.md` keeps the Ledger tokens and contrast.
5. Gate, report, push to PR 422, stop for the user's review.
