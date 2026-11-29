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

## Already decided

- Everything in the braid's "Already decided", and the skeleton the user approved.
- Mockups are drafts: they may use placeholder pictures; the motion is described per frame, and one animation may be shown moving as a sample if it helps the user judge.
- Converge loop as in 0089/A: the worker opens a draft PR with the renders, stops with it as a proposal, applies each verdict; when the user approves, the PR is made ready.

## Out of scope

- `site/`, the finished animations, the Pages workflow; `web/`, `docs/board.md`.

## Completion

- [ ] `design/site-mockups/directions.html` shows 2 or 3 directions (name, mood, light and dark palette with hex and checked contrast, typefaces with licences, a hero and a board card each), and the user's pick is in the log
- [ ] `design/site-mockups/` shows the whole page, in the picked direction,, desktop and phone width, light and dark, with the approved copy
- [ ] Each of the four animations has its key frames as stills with a caption per frame
- [ ] The board pictures come from the demo board or `docs/images/`
- [ ] The user's verdicts are in the item's log, and the mockups match the last one
- [ ] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
- [ ] The gate command from BRAID.md passes
- [ ] report.md written: what changed, why, validation, anything open

## Plan

Step 1 only (design directions); step 2 starts after the user's pick.

1. Three directions in `design/site-mockups/directions.html`: A close to the brand (Ledger Navy, Strand Violet, Poppins, Cascadia Code), B a warm "logbook" look with a serif headline, C a dark-first "operations console". The logo keeps its own colours in all three (design/README.md forbids recolouring).
2. Each: name, mood, light and dark samples (hero with the approved copy, one board card on the skeleton's made-up data), hex palette, typefaces with licences and weight, contrast of every text/background pair.
3. Fonts self-hosted as latin woff2 subsets in `design/site-mockups/fonts/`, with their OFL texts; contrast computed by a scratch script from the same values the page uses.
4. PNG renders with headless Edge/Chrome, gate, report.md, draft PR into the braid branch, stop.
