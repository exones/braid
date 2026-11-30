---
id: '0089/E'
title: "Docs: braid website: one page, early work"
status: To Do
labels: ["kind:task", "tier:S"]
dependencies: ['0089/A', '0089/B', '0089/C', '0089/D', '0089/F']
order: 50
---

## Goal

Bring the docs up to date for the braid website as a whole: where the site lives, how to preview it, how the user publishes it, and why it is built the way it is.

Expected size: about 60 lines in 4 files.

## Start here

- Everything 0089 changed, from its first strand: `git diff main...braid/0089-braid-website-one-page-early-work`, and each strand's `report.md`.
- The docs in BRAID.md `docs` (public and internal).

## Change

- `README.md`: make the programme manager's merge line ("then brings the merges into `main` to you", in "Start with a programme") true to the braid-pm skill: under a PM, stories and final PRs merge into `main` after the PM's live check unless the project's `AGENTS.md` keeps `main` the user's (found in the 0089/A review, https://github.com/exones/braid/pull/419#issuecomment-7261233455); and the site's wording on merges, as the user approved it, agrees with it.
- `README.md` line 54 ("a merge that is yours"): the same check, true to the presets and the PM (0089/A re-check, https://github.com/exones/braid/pull/419#issuecomment-7263178652).
- `README.md`: a link to the site (`https://exones.io/braid/`; the github.io address only as redirecting there), worded so it stays true while Pages is still off.
- `README.md`: an invitation to the Discord server "Braid Agentic Development" to comment and give feedback, linking https://exones.io/braid/discord/ (the redirect page from 0089/F), never the invite itself. `docs/development.md` says that a new invite changes only `site/discord/index.html`.
- `docs/development.md`: `site/` (what it is, how to preview it locally, the self-containment check, the Pages workflow and the user's steps to publish).
- `docs/decisions.md`: the site's decisions (GitHub Pages, plain static page; CSS animations with no third-party script (GSAP chosen, then dropped once the main animation went: windy-lion-8zl1); Sponsors and Ko-fi; skeleton, mockups, then the build) with their reasons.
- `docs/development.md` also names the fonts' licence (SIL OFL 1.1) and where their licence texts live.
- `docs/decisions.md` also records that the site's Pester suite (`test/pester/Site.Tests.ps1`) runs in the quick `npm run verify` too, so the quick gate needs Pester, and why (about 5 s; a clear install message without it; the 0089/C review, https://github.com/exones/braid/pull/424#issuecomment-7266710652); `docs/development.md` says Pester is needed for the quick gate.
- `docs/roadmap.md`: the site's status, if the roadmap tracks such things.
- `report.md`: each doc in BRAID.md `docs` checked, as updated or unchanged.

## Already decided

- Everything in the braid's "Already decided".

## Out of scope

- `docs/board.md` (0086 edits it), the site itself, the skills.

## Completion

- [ ] The docs from BRAID.md `docs` describe the site as it now is: where it lives, how to preview it, how to publish it
- [ ] `docs/decisions.md` records the site's decisions and their reasons
- [ ] report.md lists each doc in BRAID.md `docs` as updated or unchanged
- [ ] The gate command from BRAID.md passes
- [ ] report.md written: what changed, why, validation, anything open
