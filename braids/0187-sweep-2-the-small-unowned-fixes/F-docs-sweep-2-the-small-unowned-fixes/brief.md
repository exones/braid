---
id: '0187/F'
title: "Docs: Sweep #2: the small unowned fixes"
status: Planned
labels: ["kind:task", "tier:S"]
dependencies: ['0187/A', '0187/B', '0187/C', '0187/D', '0187/E', '0187/G']
order: 60
---

## Goal

Bring the docs up to date with everything 0187 changed (strands A to E and G; H carries its own docs), and fix the three doc leftovers triage.md assigns to 0187/F: docs/agents-md.md still saying AGENTS.md keeps main the user's under a PM (6dz5), D118 still describing the old Questions panel (kopr), and point 3 of the 0183 live-check minor findings (q6sn). One PR into the braid branch `braid/0187-sweep-2-the-small-unowned-fixes`.

Expected size: 3 leftovers plus the docs pass, a few hours.

## Start here

- `braids/0187-sweep-2-the-small-unowned-fixes/triage.md`: the rows `keep → 0187/F`.
- Each strand's report.md (A to E and G): what changed, and the docs each one already checked.
- `BRAID.md` `docs`: the public and internal docs to check.

## Change

- The docs from `docs` that 0187 made untrue: overview and README, getting started, the CLI docs and help text, board docs, roadmap status, the decisions record.

## Already decided

- See the parent brief (0187). Skills, AGENTS.md, CLAUDE.md, BRAID.md are not changed.

## Out of scope

- 0187/H (what `braid clean` deletes, not merged, the user decides): its docs, D0159.1 included, are in its own PR #669.
- Code changes; rewording decisions beyond what the strands made untrue (cnhf, shortening decisions.md, is proposed to the PM, not done here).

## Completion

- [x] 6dz5, kopr and q6sn (point 3) are fixed, or the report says why not
  Proof: report.md maps each id to its commit or reason.
- [x] Docs from BRAID.md `docs` that this braid makes untrue are updated
  Proof: report.md lists each doc checked as updated or unchanged, from reading every strand's diff from 0187/A on.
- [x] The worker gate from BRAID.md passes
  Proof: CI at this PR's head runs the full suite; locally only the docs gate, on the PM's instruction (machine overloaded).
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.

## Plan

Read every strand's report and its docs and code diff, fix 6dz5, kopr and q6sn (3), then the docs and help lines the strands left untrue or incomplete. Per the coordinator (PC at 100% CPU), only the docs gate runs locally; CI runs the full suite.
