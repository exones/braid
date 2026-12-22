---
id: '0166/D'
title: "Docs: Compact requests and a Questions panel you can group and filter"
status: To Do
labels: ["kind:task", "tier:S"]
dependencies: ['0166/A', '0166/B']
order: 40
---

## Goal

The project's docs are true, as a whole, for the compact count chips and the grouped, filtered Questions panel.

Expected size: about 100 lines in 3 files.

## Start here

- The braid's brief and log, and the reports of 0166/A and 0166/B: everything the braid changed, from its first strand. The braid card's chip is not in this braid (a follow-up story after 0162): the docs say only programme cards carry the chip.
- `docs/board.md`, "Programmes" and "The Questions panel"; `README.md`; `docs/roadmap.md`; `docs/decisions.md`.

## Change

- Bring the docs listed under `docs` in `BRAID.md` up to date as a whole: the board guide's Programmes and Questions panel sections and their screenshots, the README's board lines, roadmap status, the decisions record (why owner grouping is the default and urgency a choice), help text if any changed.

## Already decided

- Screenshots come from the demo board, never the user's real board.

## Out of scope

- Any product code.

## Completion

- [x] Docs from BRAID.md `docs` are brought up to date as a whole for what the braid changed
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.

## Plan

Read board.md and D0166.1 against the shipped code; fix what is untrue (stale 0166/C mention, stale screenshots of the old card list and panel); bring README, getting-started, roadmap and decisions up to date; no product code.
