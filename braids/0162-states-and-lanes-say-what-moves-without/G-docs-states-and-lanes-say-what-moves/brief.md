---
id: '0162/G'
title: "Docs: States and lanes say what moves without you"
status: To Do
labels: ["kind:task", "tier:S"]
dependencies: ['0162/A', '0162/B', '0162/C', '0162/D', '0162/E', '0162/F', '0162/H']
order: 70
---

## Goal

Bring braid's docs up to date as a whole for braid 0162 (States and lanes say what moves without you).

## Start here

- Everything the braid changed, from 0162/A on: the strands' reports and PRs.
- BRAID.md `docs`: the public and internal docs.

## Change

- Read everything the braid changed, from its first strand, and bring the docs from `docs` up to date as a whole: README, getting started, `docs/board.md`, `docs/cli.md`, `docs/autonomy.md`, the help text, `docs/braids-format.md` (status words, lifecycle events, hold records, the plan file's `queue:` and rows), `docs/roadmap.md` status, and `docs/decisions.md` (the states and lanes, the command names, the queue in the plan file, holds in git, limit pauses kept local, `braid wait` and `braid ci`, dropped items, with their reasons).

## Out of scope

- The skills (0162/F) and `braids/0015-…/states.md` (history).

## Completion

- [ ] Docs from BRAID.md `docs` are up to date as a whole for the braid's change
  Proof: report.md lists each doc checked as updated or unchanged.
- [ ] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [ ] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
