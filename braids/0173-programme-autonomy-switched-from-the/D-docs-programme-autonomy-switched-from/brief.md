---
id: '0173/D'
title: "Docs: Programme autonomy, switched from the board"
status: Planned
labels: ["kind:task", "tier:S"]
dependencies: ['0173/A', '0173/B', '0173/C']
order: 40
---

## Goal

Bring the project's docs up to date as a whole with everything 0173 (Programme autonomy, switched from the board) changed, from its first strand.

Expected size: about 100 lines in 6 files.

## Start here

- The braid's log and the reports of 0173/A, 0173/B and 0173/C.
- `docs` in `BRAID.md`: the public and internal docs.

## Change

- README, `docs/getting-started.md`, `docs/cli.md` (`braid programme autonomy`, `accept --programme`), `docs/board.md` (the card's autonomy control and the PM message), `docs/autonomy.md`, `docs/decisions.md` (the decision and why), `docs/roadmap.md`, the CLI's help text, and `.agents/skills/braid-pm/references/plan-format.md` if 0173/A left it.

- Upgrade (impact from 0173/A): a braid CLI older than 0173 refuses a plan with `autonomy:`, and `ci: []` now reads as `all` (it waited on nothing before): say so in the upgrade notes (`docs/getting-started.md` or the README's install section) and in the text for the PM's client notice after the merge. The PM, 2026-12-17: no plan gets an `autonomy:` line (tests and scratch repos aside) until 0173 is merged into `main` and installed on every machine that runs braid on the project; the docs say so, so PMs of other projects don't set it while an older CLI runs on another machine.

## Out of scope

- Skills and `AGENTS.md` beyond what 0173/C changed.

## Plan

1. Check every doc in `BRAID.md` `docs` against the 0173/A, B and C diffs and reports.
2. Fill the gaps: the board's action list as a whole, the upgrade notes, smaller mentions in getting-started, README, cli.md, and a roadmap line.
3. Run the worker gate (docs only) and the autonomy and CLI tests; write report.md with the PM's client notice text.

## Completion

- [x] Docs from BRAID.md `docs` match what 0173 delivered
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
