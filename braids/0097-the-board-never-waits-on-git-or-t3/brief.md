---
id: '0097'
title: "The board never waits on git or t3"
status: Working
labels: []
dependencies: []
related: ['0088', '0186']
delivery: epic
---

## Goal

Programme pm/autonomous-dev-machine, plan row P34. The user started it on 2026-12-22 ("97 would be nice indeed, you can start now"); the brief was outlined on 2026-11-28 and re-planned on 2026-12-22 against main 306e796.

On a busy machine, the board answers within a second and braid's commands end in seconds, because nothing waits on a slow `git` or `t3` process it doesn't need. Today's measurements (in [background.md](background.md)) moved the problem since 2026-11-28:

- The board's read endpoints hold 1 s in steady state, even at 100 % CPU. They miss right after a start: `/` took 9.4 s and `/api/projects` 60 s.
- The board's actions take 10 to 45 s; a refusal it could have known from its snapshot ("already answered", "the PR isn't open") took 32 and 45 s.
- `braid ask` starts 36 git processes and takes 31 s, even with a local remote.
- `t3 thread list` takes 50 s here and 131 s in a big project, against about 1 s over T3's MCP. The CLI's `accept`, `next`, `start`, `launch`, `drop` and `status` still read T3 through it while signed in. `braid clean` ran 16 minutes in another project.
- Spawning `git`, `gh` and `t3` on the board's event loop stalls it 0.2 to 1.6 s per refresh (0141).

Expected size: about 1,500 lines over 5 strands and docs.

## Strands

- 0097/A, CLI reads T3 over the sign-in, only the item, and stops at its limit: leftovers f9y0, sqmn, pruw.
- 0097/B, braid clean ends in seconds: idea sbie.
- 0097/C, braid ask and the request writes start fewer git processes.
- 0097/D, the board's event loop never blocks: leftovers jni7, 5phl, zqfe, d1zk.
- 0097/G, braid clean says what it is doing and stops a stuck step: leftover 5rby.
- 0097/E, the board answers at once after a start and on a refused action: leftover z7y0.
- 0097/H, An ordinary braid ask and handover start fewer git processes.
- 0097/I, a build with main's notice gate; 0097/J, The signed-in T3 read finds every agent.
- 0097/K, A clean by id asks T3 only about its own threads.
- 0097/L, Queue, release and hold look up only the PRs they need.
- 0097/M, Everyday reads stop waiting for what they don't need, and 0097/N, A write to the record makes fewer trips to GitHub: added by the PM on 2026-12-23 (windy-basket-sg8b), because the user said "braid speed bothers me a lot". They run after 0097/H and before 0097/K, 0097/G and 0097/E.
- 0097/O, A signed-in T3 read ends in seconds in a large project: added on the PM's order of 2026-12-23. It runs next, before 0097/N, 0097/G and 0097/E, is cut from `main` and goes into `main` early.
- 0097/P, braid status reads GitHub and T3 side by side: added on the PM's order of 2026-12-24 (leftover 2026-12-24-jx7u). 0097/Q, Take in main with 0190's releases and accepts: added by the coordinator on 2026-12-24, because the merge conflicts in product code. 0097/R, The faster commands go into main without the board's part: added on the PM's order of 2026-12-24, an early PR of 0097/L, H, M and N without 0097/D. The order from here: 0097/N, 0097/Q, 0097/R, 0097/P, 0097/E, 0097/G, 0097/K once 0088's part is in `main`, 0097/F.
- 0097/S, The board under load, measured on a GitHub runner: added on 2026-12-24 for the user's answer tiny-otter-i79b. It runs beside 0097/R's review and before 0097/E.
- 0097/T, The board keeps 0097/D's useful half, or none of it: added on 2026-12-24 for the PM's answer fuzzy-monkey-0dmz. The order from here: 0097/T, 0097/R's merge and `main` taken back, 0097/E, 0097/G, 0097/K, 0097/F.
- 0097/F, docs.

## Already decided

- The user, 2026-12-22: assume no older braid versions run anywhere (braid is unreleased and the user always runs the latest); existing data (`.braid/`, `braids/`, the record branches) must still load.
- PM-run: plan approval and merges into `main` go through the PM thread (see `## Autonomy`).
- Signed in to T3 is the main path. The CLI (`t3`) path stays as the fallback when signed out, refused or unanswered, as on the board since 0080/F.
- Related to 0088 (braid tidies up after itself in T3, on `braid/0088-braid-tidies-up-after-itself-in-t3`), agreed with its coordinator on 2026-12-22. 0097 owns how processes are spawned and awaited. 0088/A adds `-c core.fsmonitor=false` to gitio's shared argument list, and every new runner or spawn site 0097 adds goes through that list. Whichever braid merges into `main` second keeps the setting on every git spawn. 0088/B was dropped, so d1zk comes here (0097/D). 0088/D later adds a prune step to `braid clean`: 0088's coordinator merges `main` in first and keeps the step inside 0097/B's scope and timeout rules.
- Related to 0186 (longer T3 limits for accept, next, start and launch, merged 2026-12-22 as 5621d7b): 0097/A keeps those limits as the CLI fallback's.
- Leftovers jni7, zqfe, d1zk, 5phl were routed here by 0170/A; f9y0, sqmn and idea sbie by the PM on 2026-12-22, and pruw by 0187's coordinator, who leaves f9y0, sqmn and pruw out of its sweep.
- Moved from 0097/D (The board's event loop never blocks) word for word by the user on 2026-12-23 (humble-tiger-7wib), because load runs are stopped on the PC; "this branch" is then the braid branch. Nothing of 0097/D goes into `main` before this box is met, also not in an early PR. Its words changed on 2026-12-24, see the next point.
- The user, 2026-12-24 (tiny-otter-i79b): the load is measured on a GitHub runner with made-up data. The PM, 2026-12-24 (quick-robot-cp2y), set the new words of that box under Completion; humble-tiger-7wib's rule now holds for the new box: nothing of 0097/D goes into `main` before it is met.
- A later check that holds nothing back, named in 0097/S's report and in the braid's: with three gates running on the user's computer and on a copy of the real data, the loop's delay stays under 200 ms and `/`, `/api/projects`, `/api/all` and `/api/metrics` answer within 1 s, each at p99, over 15 minutes. It runs when the user allows heavy runs there again. The first minute after a start and the action times of 0097/E belong to it. The final PR names it as an open point for the user, and says that 0097/D's kept half rests on an indication, not a proof (the PM, 2026-12-24, silly-donkey-7f8i).

## Out of scope

- The board's look: no UI change. If a strand finds the page must show something new, its worker stops with a mockup (`ui` label added then).
- T3 itself (its CLI's list time is T3's), and how the install restarts the board.
- `braid status <n>` reading only its own braid: a later item (the PM, 2026-12-23), because that read also saves the whole project's alarms.

## Completion

- [x] With three gates running, the board's `/`, `/api/projects` and `/api/all` answer within 1 s at p99, including the first minute after a board start, and the board's data is never older than 60 s
  Proof: 0097/E's load run on a GitHub runner with made-up data, its rule fixed before the run and matching readiness tables, in its report; 0097/T's for the steady state. The final PR says plainly: shown on a GitHub runner, not on the user's computer, where a process start costs about 8 times as much; the check there is an open point for the user (the PM, silly-donkey-7f8i).
- [x] On one GitHub runner, beside three gates and on the same made-up data, the braid with 0097/D is not worse than without it: neither the event loop's delay nor the answer time of `/`, `/api/projects`, `/api/all` and `/api/metrics`, each at p99, and at least one of the five is better
  Proof: 0097/T's report, by the rule and tools of 0097/S and with matching readiness tables. 0097/S's own run, with the whole of 0097/D, said no (four values worse, none better). Each side runs twice for 15 minutes, in turn. A value counts as better or worse only when both runs of one side lie outside both of the other's, by more than the runs without 0097/D differ from each other. If 0097/T's run doesn't meet it for any reason, nothing worse and nothing better included, 0097/D goes out completely (the PM, fuzzy-monkey-0dmz) and the box falls away with it.
- [x] A refused board action answers within 1 s; an accepted `answer` replies once it is recorded, without waiting for the send to the agent; its time before and after is in 0097/E's report
  Proof: 0097/E's load run on a GitHub runner, both sides in one job, for the times; its tests, which fail without the change, for the reply before the send; background.md's 32 to 45 s and 22 to 27 s are the user's computer.
- [x] `braid accept`, `next`, `start`, `launch`, `drop` and `status` read T3 in seconds when signed in, and make no T3 call after their limit
  Proof: 0097/A's timings in this repository and in a large project, and its tests.
- [x] `braid clean <n>` (dry run) ends in seconds in a large project; with `--yes` it says each step and stops a stuck git, T3 or folder-delete step, except the three delete steps of leftover 2026-12-25-srmx
  Proof: 0097/B's timing (11 s) and the PM's live check of #750 (8.1 s against 68), both before 0097/G and 0097/K; 0097/G's tests for the steps. Reworded after its result by the user (curly-ladder-r7bb, 2026-12-25); before: "`braid clean <n> --yes` ends in seconds in a large project", and `--yes` was never timed there.
- [x] `braid ask --kind fyi`, the ask the 36 git processes were counted on, starts at most half of them (17); an ask of a decision starts 25 in the PM's live check (19 were expected)
  Proof: 0097/C's before and after trace counts for fyi; for a decision the count in the PM's live check of the final PR, the second ask in one throwaway clone (0097/H's and 0097/N's traces gave the expected 19). Reworded after its result by the user (curly-ladder-r7bb, 2026-12-25); before: "`braid ask` starts at most half of today's 36 git processes".
- [x] `braid new`, `list --open`, a reviewer's `launch` and `queue` wait for nothing they don't use, and a record write with nobody else writing talks to GitHub once, losing nothing when two write at once
  Proof: the tests of 0097/M and 0097/N, and the review of 0097/N that looks only at the safety of the writes.
- [x] Docs from BRAID.md `docs` are brought up to date by the docs strand
  Proof: 0097/F's report lists each doc checked.

## Autonomy

PM-run (thread 9b3a8157-f696-45de-ac39-f35a4a90cf9b): before merging a story or the final PR into main, send the PM the PR and its head, and merge only on the PM's go.

## Working at the end

With three gates running on the machine, the board still opens instantly and shows data at most a minute old. Answering a request on the board takes seconds, not half a minute, and `braid accept` or `braid clean` in a big project ends in seconds.
