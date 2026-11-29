---
id: '0089/A'
title: "Skeleton: structure, copy and storyboards"
status: To Do
labels: ["kind:task", "tier:S"]
dependencies: []
order: 10
---

## Goal

A Markdown skeleton of the braid website for the user to review before any mockup: the page's structure section by section, the draft copy, a few polished wordings of the logline, a storyboard per animation, and a short note on how to build the animations. The user reviews it (converge loop); nothing else of the site is made in this strand.

Expected size: about 300 lines of Markdown in 2 files.

## Plan

1. Read the docs and brand the brief names, and check each claim of the copy against them.
2. Write `skeleton.md`: logline wordings, the six sections, the storyboards, the build note, open questions.
3. Run the gate, write `report.md`, open a draft PR and stop with it as a proposal.

## Start here

- The braid's brief (`braid view 0089`): the outline the user approved and every decision so far, quoted.
- `README.md`, `docs/getting-started.md` (install), `docs/board.md` and `docs/autonomy.md`: what braid does, in the project's own words; the copy must stay true to them.
- `design/README.md` and `design/tokens/colors.css`: the brand (the strand symbol, Ledger Navy and Strand Violet, the tagline "Orchestrates agents. Keeps the ledger. Braids the work.").
- `docs/images/board.png`, `docs/images/board-phone.png`: what the board looks like today.

## Change

- `skeleton.md` in this item's folder (a draft for review, not part of the published site):
  - the six sections of the outline in order, each with its purpose, its headline and draft body copy (short, plain, for a developer who runs AI agents), and what sits beside it (animation, picture, buttons);
  - three to five polished wordings of the user's logline ("like you own an IT development team which doesn't need your constant attention"), each with a one-line note on its tone, recommended first;
  - the install command as it really is today (braid isn't on npm yet: a clone and `scripts/Install-Skills.ps1`), and how the page says so;
  - a storyboard per animation (four: the main schema and three scenes): its frames in order, what moves in each, the advantage it makes visible (the before, without braid, against the after, where that helps), its made-up data, and roughly how long it runs and whether it loops;
  - the footer: GitHub, GitHub Sponsors and Ko-fi (placeholders), the MIT licence, the early-work note.
- A short section in the same file, "How to build the animations": the CSS and SVG techniques proposed (for example CSS keyframes on inline SVG, steps driven by a class set when the sequence scrolls into view), how reduced motion is handled (`prefers-reduced-motion`: a still sequence of frames), the weight budget for the whole page, and what is left out (no JavaScript framework, no video, no external host), with the trade-offs in a line each.
- The item's log: each verdict of the user as it comes.

## Already decided

- Everything in the braid's "Already decided".
- Converge loop: the worker writes the skeleton, opens a draft PR and stops with it as a proposal; the coordinator puts it to the user; each verdict goes into the log; rounds repeat until the user approves; then the PR is made ready.
- The copy never claims what braid doesn't do; facts come from the docs above. The animations use made-up data (invented braid numbers, titles, PR numbers).

## Out of scope

- HTML, CSS, mockups, pictures, anything in `site/`; `web/`, `docs/board.md`.

## Completion

- [x] `skeleton.md` in the item folder has the six sections with draft copy, three to five logline wordings, the install command as it is, four storyboards (the main schema and three scenes: frames, what moves, the advantage, the data, the length) and the "How to build the animations" note
- [x] The user's verdicts are in the item's log, and the skeleton matches the last one
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
- [x] The gate command from BRAID.md passes
- [x] report.md written: what changed, why, validation, anything open
