---
id: '0194/E'
title: "Docs: Answers can be changed, and the board restarts sessions itself"
status: Planned
labels: ["kind:task", "tier:S"]
dependencies: ['0194/A', '0194/B', '0194/C', '0194/D']
order: 50
---

## Goal

The docs describe changed answers and fresh sessions as they now work, as a whole.

Expected size: about 80 lines in 5 files.

## Start here

- `git log` and the reports of 0194/B to 0194/D: everything the braid changed.
- `BRAID.md` `docs`: the list to go through.

## Change

- Read everything the braid changed, from its first strand, and bring the docs up to date: `docs/board.md` (the Questions panel, Wakes, Long threads), `docs/cli.md` (`answer --change`, `handoff --fresh`), `docs/braids-format.md` (several answers on one record), `docs/decisions.md` (D118's "no undo" amended; the fresh-session path), `README.md`, `docs/getting-started.md`, `docs/roadmap.md` and the CLI's help text where they say otherwise.

## Already decided

- A plain description of what the product does; no work status in the README.

## Out of scope

- Product code and skills.

## Completion

- [ ] Every doc in `BRAID.md` `docs` is true for this braid's changes
  Proof: report.md lists each as updated or unchanged, with the check that found it; a search for the old behaviour ("no undo", "already answered", "start it fresh by hand") finds only history.
- [ ] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [ ] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [ ] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
