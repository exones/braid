---
id: '0088/F'
title: "Docs: braid tidies up after itself in T3"
status: Planned
labels: ["kind:task", "tier:S"]
dependencies: ['0088/A', '0088/D', '0088/E', '0088/G', '0088/H', '0088/I', '0088/J', '0088/K', '0088/M', '0088/N', '0088/O', '0088/P', '0088/Q', '0088/R', '0088/S', '0088/T', '0088/U', '0088/V', '0088/W', '0088/X']
order: 60
---

## Goal

The docs are true as a whole after this braid: what braid does to keep T3 light (fsmonitor off in braid's git calls, pruning checkpoint refs, archiving orphaned subagents, removing leftover checkouts, `braid doctor` and the low-disk warning), and how a user runs it.

Expected size: about 120 lines in 5 files.

## Start here

- Everything this braid changed, from its first strand: `git diff main...braid/0088-braid-tidies-up-after-itself-in-t3` and each strand's `report.md`.
- The docs in `BRAID.md` `docs`: README, `docs/getting-started.md`, `docs/cli.md`, `docs/board.md`, `docs/autonomy.md`, the help text, `docs/development.md`, `docs/decisions.md`, `docs/braids-format.md`, `docs/roadmap.md`.

## Change

- Bring those docs up to date as a whole: `braid t3 prune-refs` in `docs/cli.md` and the help, the `clean` step, the board's archiving of orphaned subagents and its leftover-checkout sweep and low-disk warning (`docs/board.md`), `braid doctor` and the wider `braid clean` (`docs/cli.md`, the roadmap's P18), the decisions and their reasons (`docs/decisions.md`: the ref rule; archive, not delete; why 0088/B and 0088/C were dropped), the roadmap's status.

## Already decided

- Facts in 0083's report and this braid's briefs are settled; no new research.

## Out of scope

- Skills: the two sentences the user approved on 2026-12-30 (silver-piano-fmn1) are in 0088/I.

## Completion

- [ ] Every doc in `BRAID.md` `docs` is checked; report.md lists each as updated or unchanged
  Proof: report.md's list names every doc in `docs`.
- [ ] Docs from BRAID.md `docs` that this braid makes untrue are updated
  Proof: the PR's diff, and report.md's reason per doc.
- [ ] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [ ] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
