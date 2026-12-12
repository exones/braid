---
id: '0152/H'
title: "Docs: braid read commands answer in under a second"
status: To Do
labels: ["kind:task", "tier:S"]
dependencies: ['0152/A', '0152/B', '0152/C', '0152/D', '0152/E', '0152/F', '0152/G', '0152/I', '0152/J']
order: 80
---

## Goal

The project's docs describe braid as it is after 0152: the benchmark and how to run it, the process budget, the `--fresh` flag and the GitHub cache, and the speed decisions with their reasons.

Expected size: about 150 lines in 6 files.

## Start here

- Every strand report of 0152 (`braid view 0152 --links`, the log), from 0152/A on.
- `docs` in BRAID.md: the public and internal docs to check.

## Change

- Read everything 0152 changed, from its first strand, and bring the docs from `docs` in BRAID.md up to date as a whole: README, getting started, `docs/cli.md` (`--fresh`), `docs/board.md` (if 0152/G changed how the CLI and the board share data), `docs/development.md` (benchmark, output check, budget test), `docs/decisions.md` (the cache's freshness rule, merges never read the cache, the kept-benchmark form), `docs/roadmap.md` status, the CLI's help text.
- Known untrue line (0152/D review, https://github.com/exones/braid/pull/548#issuecomment-7641623997): `docs/development.md`'s "One process for many objects" bullet says a reader that needs a file the batch did not give reads it by itself; that holds only for `blobTexts`. `viewAtG` and `readMany` in `src/braids/gitbranch.ts` return null for it, and `facts` and `recap` read it as empty. Name which reader does what.

## Already decided

- Only docs; no code change.

## Out of scope

- Product code.

## Completion

- [ ] Docs from BRAID.md `docs` are up to date as a whole with what 0152 changed
  Proof: report.md lists each doc from `docs` as updated or unchanged, with a line why.
- [ ] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [ ] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
