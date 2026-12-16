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

- **First, merge `origin/main` into this strand's branch** (0166, Compact requests and a questions panel, merged into main; the braid's final PR needs it). Two conflicts, both small (seen in a trial merge on 2026-12-16):
  - `web/src/App.tsx`, the imports: keep 0162's `./Lanes.tsx` import line and take main's `question-list.ts` import, which adds `shownCount` to 0162's list.
  - `src/board/inputs.ts`, the done test inside the plans step: keep 0162's `finished(...)` (Done or Dropped) on main's `gh2.prs` (the accepted PRs): `return b !== undefined && finished(withStatuses(b, read.lifecycle ?? new Map(), gh2.prs).brief.status);`.
  Then `npm run build` and the gate's suggested tests plus the board tests both braids touch. The docs below then cover 0166's board changes too where they meet 0162's (the questions panel beside the six lanes).
- Read everything the braid changed, from its first strand, and bring the docs from `docs` up to date as a whole: README, getting started, `docs/board.md`, `docs/cli.md`, `docs/autonomy.md`, the help text, `docs/braids-format.md` (status words, lifecycle events, hold records, the plan file's `queue:` and rows), `docs/roadmap.md` status, and `docs/decisions.md` (the states and lanes, the command names, the queue in the plan file, holds in git, limit pauses kept local, `braid wait` and `braid ci`, dropped items, with their reasons).
- Also, found by the strands (decided 2026-12-16, after 0162/H):
  - `docs/design/board-screenshots/122-queued-lane.png` and `123-queued-phone.png` show the old Queued meaning (0145) and are referenced nowhere: remove them, or replace them if a doc needs them (from 0162/E).
  - "To Review" mentions left in `docs/board.md`; `docs/autonomy.md` still names `braid pause --hold` / `braid resume` for a hold where `braid hold` / `braid release` are the words now; README image alt texts that still name old lanes (0162/E updated some) (from 0162/F).
  - The queue wake (0162/H, `docs/board.md` "The queue wake"): say that a queue change made while no slot is free is marked seen and wakes nobody, and that the PM then starts the line through its other wakes, such as a slot freeing (leftover 2026-12-16-lii8).
  - The installed CLI matters: older braid CLIs refuse briefs in the new status words and plans with `queue:`; the upgrade notes (README or getting started, and docs/npm-distribution.md if it covers upgrades) say every machine running agents needs the new CLI.

## Out of scope

- The skills (0162/F) and `braids/0015-…/states.md` (history).

## Completion

- [ ] Docs from BRAID.md `docs` are up to date as a whole for the braid's change
  Proof: report.md lists each doc checked as updated or unchanged.
- [ ] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [ ] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
