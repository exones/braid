---
id: '0193'
title: "An accepted change stays accepted, and squash merges work"
status: Working
labels: ["kind:goal"]
dependencies: []
related: ['0190', '0187', '0097', '0191', '0194']
delivery: epic
---

# An accepted change stays accepted, and squash merges work

## Goal

Programme pm/autonomous-dev-machine, plan row P87, for the release candidate. A change that waits for the user's merge can still be merged at the head they saw, after a hand-off or a pause; and braid merges in a repository that allows only squash or rebase merges.

From three inbox ideas: 2026-12-07-ljzt (a hand-off moves an accepted PR's head; its duplicates 2026-12-07-qqg2, 2026-12-07-uwsl, 2026-12-17-1nbt and 2026-12-17-wkvr are closed), 2026-11-26-cae2 (a pause checkpoint withdraws an open handover) and 2026-12-22-z4it (accept can't squash-merge). Full text: `braid inbox show <id>`.

## Already decided

- The user, 2026-12-22 (silly-river-5s8y), chose these as numbers 2 and 4 of ten ideas and refused number 7: **no check is loosened**. No accept with an open box or a failed check (5mdn, ncxm), and no head comparison that ignores hand-off or log files.
- The user, for the whole programme: "don't overblow skills, try to see how to make easier, don't create spaghetti states and lean more to realiable calls like with requests". So the CLI does the work in one call, a skill only names the call, and there is no new state.
- **Hand-offs.** A coordinator's hand-off always goes to the record branch, whether or not a PR is open: one rule, no case to judge. Hand-offs already on braid branches are still read. A PM's hand-offs stay on `pm/<slug>`, which is no PR's branch.
- **Pause checkpoints.** While the item's PR is accepted or handed over, `braid log --checkpoint` writes to the same place, so nothing is left to commit on the PR's branch.
- **Merge method.** Merge commit where it is allowed, as today; else squash; else rebase. No option and no project setting: where a repository allows several, it stays a merge commit. (z4it itself asked for a `--squash` choice in a repository that allows both. This plan doesn't build that.)
- The planning PR is merged by a braid call too, because the skill's fixed `gh pr merge --merge` fails in a squash-only repository like the others.
- Related to 0190 (Sweep #3: the bugs among the ideas, and the last leftovers, on `braid/0190-sweep-3-the-bugs-among-the-ideas-and-the`): 0190/E (braid accept says what happened and what to do next) changes `src/commands/done.ts` and `src/commands/coordinate.ts`. 0193/B starts only once 0190/E is in `main`. The evidence for the ideas is in 0190's `triage.md`.
- Related to 0187 (Sweep #2: the small unowned fixes, on `braid/0187-sweep-2-the-small-unowned-fixes`): it changed `src/commands/done.ts`, `src/commands/wait.ts` and `src/braids/logs.ts`. It is in `main` since 2026-12-23.
- Related to 0097 (The board never waits on git or t3, on `braid/0097-the-board-never-waits-on-git-or-t3`): 0097/C makes request writes start fewer git processes in `src/braids/requests.ts`. 0193/A adds one folder to the record branch there and must keep 0097/C's process count. Whichever lands second adapts.
- Related to 0191 (Braid numbers never clash, and the record branch is braid-records, planned on `plan/numbers-and-records`): it renames the record branch. Code here uses only the shared constant (`REQUESTS` in `src/braids/requests.ts`), and docs and skill text say "the record branch" without its name where they can, so whichever lands second has nothing to do.
- Related to 0194 (Answers can be changed, and the board restarts sessions itself, planned on `plan/answers-changed-sessions-restarted`): 0194/D adds `--fresh` to `braid handoff`, so one call writes the hand-off and asks for the fresh session. The form is `braid handoff <number> --file - [--moment <word>] [--thread <id>] [--fresh]`: 0193/A builds all of it but `--fresh`. In the skills, 0193/C changes how a hand-off is written and where it lives, 0194/D how the fresh session starts. 0194/D starts after 0193/A and 0193/C are in `main`. Proposed to its coordinator on 2026-12-23.
- The PM approved the plan on 2026-12-22 (silly-ladder-q00p), with the two notes on the branch name and on a refused hand-off. The user allowed one throwaway private GitHub repository for 0193/B on 2026-12-23 (thirsty-ladder-0sbb, "Yes, one private repository").
- Order: A, then C (the skill's hand-off text), then an early PR into `main` with these two, because 0194/D (The board starts every fresh session) waits for them; then E (what the PM's live check of 0193/A found, asked for before the final PR), B and D (the PM, 2026-12-24). The skill's text for merging a planning PR moved from C to D, since it needs B.
- Limits on this computer until the user lifts them (the PM, 2026-12-24): no local tests, builds, type checks or gates, stop no process, no script that lists or watches processes, no bursts of commands. CI proves: open a draft PR early and batch fixes, since a CI run takes 35 to 40 minutes.
- No compatibility with older braid versions; existing data still loads.
- Models: Claude_Everix / claude-opus-5-6 for the coordinator, spikes and tier L; claude-sonnet-5-6 for the other workers and for reviewers; all effort=medium. No worktree with less than 30 GB free on the system drive.
- Never drive the F: drive, never use the clipboard, never test against the real board, T3 or home folder.

## Out of scope

- Any loosened check. Merge queues. A choice of merge method. The PM's hand-offs.

## Completion

- [ ] A change waiting for the user's merge can be merged at the head they saw, after a hand-off and after a pause, for a story and for a goal's final PR
  Proof: 0193/A's end-to-end test: the PR's head commit is the same before and after, the handover is still open, and `braid accept --merge` at that head succeeds.
- [ ] braid merges strands, planning PRs, stories and final PRs in a squash-only repository
  Proof: 0193/B's run on a real squash-only GitHub repository, with the PR links.
- [ ] The skills name the new calls and got no longer
  Proof: `git diff --stat` of `.agents/skills/` in the PRs of 0193/C and 0193/D, with word counts before and after.
- [ ] Docs from BRAID.md `docs` that this braid makes untrue are updated
  Proof: 0193/D's report.md lists each doc checked as updated or unchanged.

## Autonomy

PM-run (thread 9b3a8157-f696-45de-ac39-f35a4a90cf9b): before merging a story or the final PR into main, send the PM the PR and its head, and merge only on the PM's go.
0193/C changes skills: the coordinator merges its PR into the braid branch after its review and green CI on both systems (the PM, 2026-12-24), and the user merges the text with the early PR into main, which names its skill files. 0193/D changes a skill too: its PR goes to the user through the PM and the user merges it. The early PR and the final PR then carry skill changes too, so the user merges those as well.
