---
id: '0204/D'
title: "Merge and Start show under way until they have happened"
status: Planned
labels: ["kind:story", "tier:M", "ui"]
dependencies: ['0204/C']
order: 40
---

## Goal

After a click on Merge or Start the user can go on, and the card says it is under way until the PR is merged or the agent runs, or why it isn't.

Expected size: about 350 lines in 8 files.

## Start here

- [The approved mockups](../mockups/outgoing.png), frame 5: Merging, Starting.
- `src/commands/board.ts`: `mergeAction`, `startAction`. `web/src/App.tsx`: the Merge and Start dialogs.
- 0204/A's and 0204/C's reports.

## Change

- Both are saved and go out through the runner; the dialog closes at the click.
- **Merge:** all of today's checks (open, the confirmed head, green) run right before the coordinator is asked. The card says "Merging PR #88: asked at 14:02, not merged yet" until GitHub shows it merged. The board still merges nothing itself. Not merged an hour after it was asked: the line says so, with Open thread.
- **Start:** "Starting" until T3 shows the coordinator running. The warning about another model shows on the card.
- **Never twice:** a Start or a Merge message whose reply got lost isn't sent again by itself. The board looks for the thread or the message; when it can't tell, the card says "may have started" with Open T3 and Retry.
- Shared: `mergeAction` and `startAction` (the card, the Questions panel).

## Already decided

- What may be merged or started, and who does it, doesn't change.
- **Isolation:** a test board or a demo runs with a home of its own (`~/.braid` is never used) and a `trace.json` of its own that names a copy of the database. A copied `trace.json` still names the real one. No `braid board service ...`, no real Scheduled Task, no clipboard.

## Completion

- [ ] Merge and Start reply at once, and say under way until they have happened
  Proof: tests with a slow GitHub and T3; the state ends when the snapshot shows the PR merged and the thread running.
- [ ] A board killed during a Start never launches a second coordinator by itself
  Proof: tests that kill it before and after T3 took the launch. Known bad case: with the look-up switched off the second test must fail.
- [ ] A PR whose head moved or whose checks turned red between the click and the send isn't asked for, and comes back with the reason
  Proof: a test for each.
- [ ] The page matches frame 5 for these cards, on a desktop and on a phone
  Proof: screenshots from the demo beside the mockups.
- [ ] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [ ] The worker gate from BRAID.md passes
  Proof: the type check's output in report.md's Verified section; the tests are proved by CI on the PR's final head.
- [ ] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
