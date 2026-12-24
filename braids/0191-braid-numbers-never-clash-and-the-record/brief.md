---
id: '0191'
title: "Braid numbers never clash, and the record branch is braid-records"
status: Working
labels: ["kind:goal"]
dependencies: []
related: ['0097', '0188', '0101']
delivery: epic
---

## Goal

Programme pm/autonomous-dev-machine, plan row P88, for the release candidate. Two people or agents who plan at the same moment, on two machines or in two threads, always get two different braid numbers. And the shared record branch, which holds requests, holds, snoozes and the lifecycle, gets its lasting name, `braid-records`: existing projects move to it by themselves with nothing lost.

Sources: inbox ideas 2026-12-17-jwpf (with its duplicates 2026-11-25-1hox and 2026-11-28-l2s7) and 2026-12-15-sezv; 0188/B's report, row 1 of its table and its two-clone simulation.

## Already decided

- The user, from the ten proposed ideas (silly-river-5s8y): "Silver river A but don't take #7"; these are numbers 3 and 10. The name `braid-records` was agreed on 2026-12-15.
- The user, for the whole programme: "don't overblow skills, try to see how to make easier, don't create spaghetti states and lean more to realiable calls like with requests".
- The number is reserved as one more event in the item's existing lifecycle file, through the record's existing writer. No new file kind, folder, command or stored status.
- How the branch moves (golden-wagon-eaxf, A, decided by the PM in the user's free mode, 2026-12-23): by itself, the old branch kept, no mirror, and `braid-inbox` stays a branch of its own. 0191/B's brief holds the design. The `reserved` event is approved with it.
- The old branch `braid-requests` is never deleted without the user's word.
- Not part of this braid: strand letters (they can clash the same way, but a braid has one coordinator), and anything else for teams (0188/B F2 to F7).
- Order: 0191/A first, since its retry when two machines create the branch at once is also what the move needs; then 0191/B; then the docs.
- Related to 0097 (The board never waits on git or t3, on `braid/0097-the-board-never-waits-on-git-or-t3`): its strand 0097/C (braid ask and the request writes start fewer git processes) rewrites the record's writer and pins its git process count. 0191/A starts once 0097/C is in `main` (an early PR, asked for by the PM), and this braid keeps that count.
- 0093 (Nothing personal in what agents publish, on `braid/0093-nothing-personal-in-what-agents-publish`): its strand 0093/B (Public record text is refused when it names private details) changes the request commands, and 0093/A the braid skills. 0191/A shares no code file with them and doesn't wait; 0191/B starts after 0093/B is in `main` (the PM, 2026-12-23). The order in the request files is 0194/B, then 0093/B, then this braid.
- Related to 0101 (Versions and updates, Backlog): it owns versions and migrations in general. This braid moves one branch and builds no migration framework; 0101 can note the move as its first case.
- 0189 (Safer state files, on `braid/0189-safer-state-files-and-a-local-index`) owns local files in `.braid/`; this braid changes none of their formats and keeps the lock file `.braid/requests.lock` under its name.
- Related to 0188 (Release readiness): the source of the finding.

## Limits

- Tests and simulations use scratch clones with a local bare `origin`; never the real board, T3, the home folder or this repository's real record branch. Never drive F:, never the clipboard. No worktree while C: has under 30 GB free.
- Every full gate on this machine runs as `braid gate -- npm run verify` (two at a time; exit 75 means no slot within 10 minutes: run it again). Agents stop only processes they started, by id, and never run `braid board service` or `braid clean` for the whole project.
- No older braid version needs support, but data already written must load, here and in other projects.

## Completion

- [x] Two `braid new` runs at the same moment on two clones of one repository get two numbers; offline or without a remote it still works and says the number isn't reserved
  Proof: 0191/A's tests in CI on the final PR's head; the same two-clone run on `main` before this braid gives one number twice (0188/B, case 1).
- [x] An existing project moves to `braid-records` by itself with nothing lost, also while the board, several agents and a second machine still write to the old branch
  Proof: 0191/B's move test in CI on the final PR's head: every event written on either branch, before, during and after the move, is read afterwards.
- [x] The docs and skills name `braid-records` and say what a reserved number does and doesn't promise
  Proof: 0191/C's report lists each doc checked as updated or unchanged.

## Autonomy

PM-run (thread 9b3a8157-f696-45de-ac39-f35a4a90cf9b): before merging a story or the final PR into main, send the PM the PR and its head, and merge only on the PM's go.
