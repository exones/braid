---
id: '0078/I'
title: "Docs: Sweep: 0040 leftovers and a flaky test"
status: To Do
labels: ["kind:task", "tier:S"]
dependencies: ['0078/A', '0078/B', '0078/C', '0078/D', '0078/E', '0078/F', '0078/G', '0078/H', '0078/J', '0078/K', '0078/L', '0078/M', '0078/N', '0078/O', '0078/P', '0078/Q', '0078/R']
order: 90
---

## Goal

The project's docs are true as a whole after this braid: read everything 0078 changed from its first strand and bring the docs from BRAID.md `docs` up to date (overview and README, getting started, roadmap status, the decisions record, help text).

Expected size: about 50 to 150 lines in up to 8 docs.

## Start here

- The braid's log and each strand's `report.md` (`braid view 0078` and its strands), then the diff of the braid branch against main.
- BRAID.md `docs`: the public and internal docs to check.

## Change

- Each doc that a strand made untrue, or that misses what changed (development.md for the gate, cli.md for wait/pause/notify/decisions/autonomy, braids-format.md for recaps, board.md for pushes, roadmap.md status, decisions.md for any decision this braid took, with a per-braid id).

## Already decided

- No change to `.agents/skills/`, AGENTS.md, CLAUDE.md or BRAID.md (braid brief); gaps there go to report.md for a leftover.

## Out of scope

- Product code.

## Completion

- [x] Docs from BRAID.md `docs` are up to date with everything 0078 changed
- [x] report.md lists each doc from BRAID.md `docs` as updated or unchanged
- [x] The gate command from BRAID.md passes
- [x] report.md written: what changed, why, validation, anything open

## Plan

1. Check each doc from BRAID.md `docs` against the strand reports and the braid's diff against main.
2. decisions.md: drop the two sentences quoting history-only wording (D101, D121), fix D91's `braid wait` sentence, add D0078.2 to D0078.6, with dated lines in the history.
3. README docs table, roadmap status, braids-format lock wait.
4. Docs gate and link check, then `npm run verify` once.
