---
id: '0089/C'
title: "Build the page"
status: To Do
labels: ["kind:story", "tier:M", "ui"]
dependencies: ['0089/B']
order: 30
---

## Goal

Build the braid website as the user approved it in the mockups (0089/B): one self-contained static page in `site/` with the approved layout (calm hero, the before/after with Claude Code and T3 Code, the discipline block, the "A day with braid" rows of problem and demo-board crop, the early-preview and install block), its moving crops, the donation buttons as placeholders and `.github/FUNDING.yml`, plus a check in the gate that keeps the page self-contained.

Expected size: about 900 lines in 6 to 10 files, plus pictures.

## Start here

- `design/site-mockups/` (page.html, its README and the crops) and the 0089/B log and report: the approved mockups and the user's verdicts; `braid decisions 0089` for every answer, including the three answered after the mockups (the main animation sleepy-magnet-i08y, the discipline heading green-forest-675k, GSAP or plain CSS windy-lion-8zl1).
- `design/site-mockups/page.html`: the approved copy and layout, the source for the build (it supersedes 0089/A's `skeleton.md` wherever they differ; the skeleton keeps the reasons and the weight budget).
- `scripts/Verify.ps1`, `scripts/Test-Pester.ps1`, `test/pester/`: the gate, and where a new Pester suite goes (AGENTS.md).

## Change

- `site/index.html`, its CSS (a file or inline), CSS animations for the two moving crops, `site/img/` for the logo, favicon and pictures (copied from `design/`, the demo board renders): the page as approved. Animations start when they scroll into view; with `prefers-reduced-motion` each is a still, readable sequence of frames. Light and dark by `prefers-color-scheme` by default; a small switch in the header overrides it, as drawn in the mockups, and the choice is remembered in localStorage (every read and write wrapped in try/catch); with no script the system setting still applies. Works opened straight from disk.
- `site/.nojekyll`, so Pages serves the folder as it is.
- `.github/FUNDING.yml`: `github:` and `ko_fi:` with placeholder values and a comment that the user replaces them once the accounts exist. The page's buttons are marked as placeholders, visibly and with a comment in the HTML.
- `test/pester/Site.Tests.ps1`, run by the gate: every local reference in `site/` resolves; no script, style, font or image is loaded from another host (links out, such as GitHub, are fine); the page has a `prefers-reduced-motion` rule.

## Already decided

- Everything in the braid's "Already decided"; the approved mockups and copy.
- The design direction is Ledger, in light and dark (ancient-kitten-0coy). The user's addition with it (through the PM): "Switch would be nice": the light/dark switch above.
- Plain HTML, CSS and SVG (windy-lion-8zl1, B: no GSAP): the moving crops are CSS animations (keyframes, looping with a short pause, paused with a Pause control and off with `prefers-reduced-motion`); the page's own small script only for the theme switch and, if needed, for starting a loop when it scrolls into view; the page stays whole without script. No third-party script, no framework, no build step, no npm dependency. No main animation (sleepy-magnet-i08y, A). The discipline heading is "Discipline, built in." with "Your agents work like a well-run team." (green-forest-675k, A).
- Fonts: before the site can go public, settle whether a cut-down (subset) copy of Cascadia Code may keep its name under its licence (a Reserved Font Name, if its OFL declares one); the safe default is to ship the upstream font file unmodified, or a font without a reserved name. Found in 0089/B; the same answer applies to the subset in `design/site-mockups/fonts/` (replace or remove it there too if needed). Say in report.md what was checked and chosen, citing the licence text.
- From the 0089/B re-check (https://github.com/exones/braid/pull/422#issuecomment-7266010307): the stalled crop's "Stalled after a nudge … for 14m" can't happen before 20 minutes on a real board: give it a time a real board can show; loops start when they scroll into view (the mockups README leaves it out); follow the mockups README where its reduced-motion wording differs from this brief. "You choose who merges." stays as the user was told; "Not a fixed merge rule." is an option if the "Not …" list reads better with it, logged as a decision.
- The page's weight stays within the budget in the skeleton's animation note.

## Out of scope

- The Pages workflow (0089/D); `web/`, `docs/board.md`; changing the board to take pictures.

## Completion

- [ ] `site/index.html` matches the approved mockups (polite-forest-v8ip) with the answers after them: the layout, the approved copy, every "A day with braid" row with its crop, including the nudge row
- [ ] The crops are the demo board's, compressed to the picture budget; with reduced motion each moving crop is a still; the page reads well at 375 px and desktop width, light and dark (screenshots in the PR)
- [ ] The page works opened from disk and loads nothing from another host and ships no third-party script; the Pester suite checks it and runs in the gate
- [ ] The fonts' licence texts (SIL OFL 1.1) ship next to the font files
- [ ] The header's light/dark switch overrides the system setting and is remembered across visits; with script off, or storage blocked, the page follows the system setting
- [ ] An "Early preview" badge shows by the headline, and its short note sits further down as in the approved mockups (it works and the author uses it daily; rough edges and changes; install from the repository, no npm release yet), and no line on the page claims stability or production readiness
- [ ] `.github/FUNDING.yml` and the page's donation buttons exist, marked as placeholders
- [ ] The board and phone pictures come from the demo board
- [ ] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
- [ ] The gate command from BRAID.md passes
- [ ] report.md written: what changed, why, validation, anything open
