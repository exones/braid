---
id: '0159/G'
title: "Docs: braid clean never removes what it shouldn't, and is fast in a big project"
status: To Do
labels: ["kind:task", "tier:S"]
dependencies: ['0159/A', '0159/B', '0159/C', '0159/D', '0159/E', '0159/F', '0159/H', '0159/I']
order: 70
---

## Goal

The project's docs describe `braid clean` as it is after 0159: what it never removes and why each folder is kept, the cleanup request, the plan and PM worktree sweep, and its speed and progress output.

Expected size: about 100 lines in 4 files.

## Start here

- Every strand's report.md and PR in 0159, from 0159/A.
- The docs under `docs` in BRAID.md.

## Change

- Read everything the braid changed, from its first strand, and bring the docs from `docs` in BRAID.md up to date as a whole: README and overview, getting started, docs/cli.md (`braid clean`, the cleanup request), roadmap status, docs/decisions.md (the keep rules and why), the CLI's help text.

## Already decided

- Don't change the skills, AGENTS.md or BRAID.md.

## Completion

- [x] Docs from BRAID.md `docs` that this braid makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.

## Plan

- Read every strand's report and the braid's log; check the keep rules against `src/commands/clean.ts` and `src/braids/remove-worktree.ts`.
- Move `braid clean`'s single table cell in docs/cli.md into its own section (removes, never removes, cleanup request, speed and progress); bring README, braids-format, roadmap, decisions, development and the help line up to date.
