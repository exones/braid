---
id: '0089/B'
title: "Mockups: the page and its animations"
status: To Do
labels: ["kind:task", "tier:S", "ui"]
dependencies: ['0089/A']
order: 20
---

## Goal

Mockups of the braid website from the approved skeleton (0089/A), for the user to review before anything is built: the whole page at desktop and phone width, in light and dark, and the key frames of each of the five animations, on made-up data. Converge loop: the worker stops with the mockups; nothing is built before the user approves.

Expected size: about 600 lines in 4 to 8 files (HTML and SVG), plus a few PNG renders.

## Start here

- 0089/A's `skeleton.md` and its log: the approved structure, copy, logline and storyboards, and the user's verdicts.
- `design/README.md`, `design/tokens/colors.css`, `design/logo/svg/`, `design/icons/`: the brand.
- `docs/images/board.png`, `docs/images/board-phone.png` and `braid board --demo` (docs/board.md): the source of the board pictures.

## Change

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

- [ ] `design/site-mockups/` shows the whole page, desktop and phone width, light and dark, with the approved copy
- [ ] Each of the five animations has its key frames as stills with a caption per frame
- [ ] The board pictures come from the demo board or `docs/images/`
- [ ] The user's verdicts are in the item's log, and the mockups match the last one
- [ ] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
- [ ] The gate command from BRAID.md passes
- [ ] report.md written: what changed, why, validation, anything open
