---
id: '0089/C'
title: "Build the page"
status: To Do
labels: ["kind:story", "tier:M", "ui"]
dependencies: ['0089/B']
order: 30
---

## Goal

Build the braid website as the user approved it in the mockups (0089/B): one self-contained static page in `site/` with its four animations, the board and phone pictures, the donation buttons as placeholders and `.github/FUNDING.yml`, plus a check in the gate that keeps the page self-contained.

Expected size: about 900 lines in 6 to 10 files, plus pictures.

## Start here

- `design/site-mockups/` and the 0089/B log: the approved mockups and the user's verdicts.
- 0089/A's `skeleton.md`: the copy, the storyboards and the animation note.
- `scripts/Verify.ps1`, `scripts/Test-Pester.ps1`, `test/pester/`: the gate, and where a new Pester suite goes (AGENTS.md).

## Change

- `site/index.html`, its CSS (a file or inline), inline SVG for the animations, `site/img/` for the logo, favicon and pictures (copied from `design/`, the demo board renders): the page as approved. Animations start when they scroll into view; with `prefers-reduced-motion` each is a still, readable sequence of frames. Light and dark by `prefers-color-scheme` by default; a small switch in the header overrides it, as drawn in the mockups, and the choice is remembered in localStorage (every read and write wrapped in try/catch); with no script the system setting still applies. Works opened straight from disk.
- `site/.nojekyll`, so Pages serves the folder as it is.
- `.github/FUNDING.yml`: `github:` and `ko_fi:` with placeholder values and a comment that the user replaces them once the accounts exist. The page's buttons are marked as placeholders, visibly and with a comment in the HTML.
- `test/pester/Site.Tests.ps1`, run by the gate: every local reference in `site/` resolves; no script, style, font or image is loaded from another host (links out, such as GitHub, are fine; the local vendored GSAP file is allowed); the page has a `prefers-reduced-motion` rule.

## Already decided

- Everything in the braid's "Already decided"; the approved mockups and copy.
- The design direction is Ledger, in light and dark (ancient-kitten-0coy). The user's addition with it (through the PM): "Switch would be nice": the light/dark switch above.
- Plain HTML, CSS and SVG, animated with GSAP (tidy-button-zz4w): one local, vendored GSAP file under `site/` (with ScrollTrigger if useful) and its licence notice, timelines for the main schema and the scenes; the page stays whole without script. No framework, no build step, no npm dependency.
- The page's weight stays within the budget in the skeleton's animation note.

## Out of scope

- The Pages workflow (0089/D); `web/`, `docs/board.md`; changing the board to take pictures.

## Completion

- [ ] `site/index.html` matches the approved mockups: six sections, the approved copy, the four animations on made-up data
- [ ] With reduced motion each animation is a still sequence of frames; the page reads well at 375 px and desktop width, light and dark (screenshots in the PR)
- [ ] The page works opened from disk and loads nothing from another host (the GSAP file is local); the Pester suite checks it and runs in the gate
- [ ] GSAP's licence notice ships next to the vendored file
- [ ] The header's light/dark switch overrides the system setting and is remembered across visits; with script off, or storage blocked, the page follows the system setting
- [ ] "Early preview" shows by the headline with its short note (it works and the author uses it daily; rough edges and changes; install from the repository, no npm release yet), and no line on the page claims stability or production readiness
- [ ] `.github/FUNDING.yml` and the page's donation buttons exist, marked as placeholders
- [ ] The board and phone pictures come from the demo board
- [ ] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
- [ ] The gate command from BRAID.md passes
- [ ] report.md written: what changed, why, validation, anything open
