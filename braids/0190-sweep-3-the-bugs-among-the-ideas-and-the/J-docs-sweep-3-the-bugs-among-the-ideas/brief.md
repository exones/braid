---
id: '0190/J'
title: "Docs: Sweep #3: the bugs among the ideas, and the last leftovers"
status: Planned
labels: ["kind:task", "tier:S"]
dependencies: ['0190/A', '0190/B', '0190/C', '0190/D', '0190/E', '0190/F', '0190/G', '0190/H', '0190/I', '0190/K', '0190/L', '0190/M', '0190/N', '0190/O']
order: 100
---

## Goal

The docs say what braid does after this sweep, as a whole, for someone who reads them for the first time.

Expected size: about 150 lines in 5 files.

## Start here

- The merged strands' reports in this braid's folder: what each changed and which docs it already updated.

## Change

- The docs named under `docs` in `BRAID.md`: bring them up to date with everything this braid changed, from its first strand; remove text it made untrue.
- docs/board.md: with 0190/H's switch the board "lists no threads from T3", not "reads nothing from T3".

## Already decided

- Starts: last, after every other strand of this braid.
- No agent instructions change here (skills, AGENTS.md, CLAUDE.md, BRAID.md), so the tier is S.

## Out of scope

- Shortening docs/decisions.md (inbox 2026-11-28-cnhf, the user's decision).

## Completion

- [ ] Every doc under `docs` in BRAID.md is true for what this braid changed
  Proof: report.md lists each doc checked as updated or unchanged, and each behaviour change of the strands with the doc that names it.
- [ ] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section.
- [ ] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
