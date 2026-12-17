---
id: '0174/C'
title: "Docs: Done is Done: one lane state every reader uses"
status: Planned
labels: ["kind:task", "tier:S"]
dependencies: ['0174/A', '0174/B']
order: 30
---

## Goal

The project's docs say how an item's Done is recorded and read after this braid, as a whole: read everything 0174 changed, from 0174/A, and bring the docs from `docs` in `BRAID.md` up to date.

Expected size: about 80 lines in 5 files.

## Start here

- The reports of 0174/A and 0174/B, and the braid's log (the PM's answer on where Done is recorded).
- `docs/decisions.md` D105 and D106; `docs/braids-format.md` (lifecycle); `docs/board.md` (how a lane is chosen, nudges); `docs/cli.md` (`braid edit`, `check --plan`, `status`, `list`).

## Change

- `docs/decisions.md`: a new decision row narrowing D105 (where Done is recorded, why), and the stale marker.
- `docs/braids-format.md`, `docs/board.md`, `docs/cli.md`, the CLI help text, `README.md` and `docs/roadmap.md` where they say otherwise.

## Already decided

- See the braid's brief. Skills are not edited; a skill sentence this braid made untrue goes to the PM as a proposal in report.md.

## Out of scope

- Code changes.

## Completion

- [ ] Docs from BRAID.md `docs` are up to date with everything 0174 changed, as a whole
  Proof: report.md lists each doc in `docs` (public and internal) checked as updated or unchanged, and any skill sentence made untrue.
- [ ] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [ ] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
