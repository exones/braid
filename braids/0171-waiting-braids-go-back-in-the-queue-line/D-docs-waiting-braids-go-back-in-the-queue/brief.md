---
id: '0171/D'
title: "Docs: Waiting braids go back in the queue line"
status: Planned
labels: ["kind:task", "tier:S"]
dependencies: ['0171/A', '0171/B', '0171/C']
order: 40
---
## Goal

The project's docs tell the truth about the line after 0171: what Working, Queued and Held mean, how a started braid goes back in the line and comes out with a continue, how Go returns to the line, and why the change was made.

Expected size: about 120 lines in 6 files.

## Start here

- The braid's brief (`../brief.md`) and every strand's report.md and diff, from 0171/A on.
- `docs` in `BRAID.md` (public and internal lists), `docs/board.md` ("How an item's lane is chosen", "Queued", "Moving cards", "The waits badge", "Hold and Go", "Programmes"), `docs/cli.md` (queue, wait, hold, release, launch), `docs/decisions.md` (D0145.1, D0145.2, D0162.3, D0162.4, D0162.6).

## Change

- Read everything the braid changed and bring the docs from `docs` up to date as a whole: README, getting started, `docs/cli.md`, `docs/board.md`, `docs/autonomy.md` if it names the hold or the wait, the roadmap's status, the help text.
- `docs/decisions.md`: new rows (D0171.n) for the line holding started braids, the slot rule, `--for pm` joining the line, take and continue, the launch refusal, Go to the line and the coordinator's message, each with its why (the user's words, 2026-12-16, and the case that led to it: five braids sitting in Working 1 to 8 days); mark D0162.4 and D0145.2 as changed by them.

## Already decided

- The decisions record keeps the old rows and marks them changed; nothing is deleted.

## Out of scope

- Skill text (0171/C); product code.

## Plan

Check every doc in BRAID.md `docs` against 0171/A to C; mark D0162.4 and D0145.2 changed (D0162.3 and D0162.6 extended) with the why; add the board screenshot; fill the gaps in getting started, README, roadmap, board.md and cli.md.

## Completion

- [x] Docs from BRAID.md `docs` are true for the line after 0171, and docs/decisions.md records the change to D0162.4 and D0145.2 with its why
  Proof: report.md lists each doc in `docs` checked as updated or unchanged, and the new decision ids.
- [x] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
