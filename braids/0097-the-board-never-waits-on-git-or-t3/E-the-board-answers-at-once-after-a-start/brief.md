---
id: '0097/E'
title: "The board answers at once after a start and on a refused action"
status: Planned
labels: ["kind:story", "tier:M", "experiment", "ui"]
dependencies: ['0097/C', '0097/D', '0097/S', '0097/T', '0097/U']
order: 54
---

## Goal

Right after the board starts, `/` and `/api/projects` answer within 1 s, with whatever the board has, instead of waiting for each project's first read (today 9.4 s and 60 s). A board action that will be refused ("already answered", "the PR isn't open") says so within 1 s from the board's snapshot, not after 32 to 45 s. An accepted `answer` finishes at least twice as fast as today's 22 to 27 s.

Expected size: about 300 lines in 5 files, without the lock waits; if they take more than about 150 lines, stop and propose a strand of their own.

## Start here

- The braid's [background.md](../background.md): the probe across the restart and the action times from the service log.
- `src/commands/board.ts`: `answer` (`/api/all`, `/api/projects` await each feed's `ready`), the static file route, `runAction`, `answerAction` (`boardAnswer`, then `wakePageAnswer` over the `t3` runner), `mergeAction`, the order actions (`laneMoveActions`).
- `src/board/feed.ts`: `ready`, `good`, `readAt`.
- The page's handling of a project with no read yet (what `held` returns with `board` undefined): check it already shows a "reading" state. If it doesn't, stop and propose a mockup.

## Change

- First find where an action's time goes: time each step of `answer`, `merge` and `order` (request write, wake, GitHub) in the board's log on the GitHub runner, beside the gates. Nothing is timed on the user's computer.
- **The load run**, on a GitHub runner, before and after in one job, on a throwaway branch `tmp/0097-E-load`: the tools and made-up data of 0097/S (`../S-the-board-under-load-measured-on-a/run/`, run last by 0097/T, `../T-the-board-keeps-0097-d-s-useful-half-or/run/`), with two additions: a probe of `/`, `/api/projects` and `/api/all` every 500 ms from the moment the board listens, over the first minute and again in steady state, with the age of the data each answer carries (the braid's first box: never older than 60 s), and timed actions (a refused `answer`, a refused `merge`, an accepted `answer`). Side A is the braid branch this strand was cut from, side B this strand's head; both have 0097/D's kept half. The stubs' delays, the number of starts and the known bad case are in the readiness table.
- **The pass rule is written and committed before the run** (`run/before.md`), as in 0097/T, with the limits of the Completion boxes, and isn't changed after it. Any extra timer, monitor or log line runs on both sides or on neither (0097/T's one better value is in doubt because only one side had one).
- If the first minute misses 1 s on the runner, stop and report the numbers; the coordinator takes them to the PM before anything more is built.
- `/api/projects` and `/api/all` answer with the snapshots they have, and a project still on its first read says so, instead of awaiting it; `/` never waits on a feed.
- An action first checks what the board's last snapshot already knows (the request is answered, the PR isn't open) and refuses at once; the full check still runs when the snapshot can't decide.
- The `answer` action's wake goes over the sign-in when signed in (as 0097/A does for the CLI) and doesn't hold the reply once the answer is recorded, if the page doesn't need the wake's result to show (check what it shows from `woken` and `wake`).
- The synchronous git calls left in the request writes that actions run become asynchronous (0097/D's report.md lists them; 0097/C held those files).
- No action waits synchronously for the lock of the record branch (`braid-records` since 0191), or a programme's plan lock, while an asynchronous write of the same process may hold it: both then hang for up to 60 s and the action fails with "is locked". On main that can happen to Hold, Go, Release, queue moves, Backlog and Drop against the Done recorder, wake marks, T3 requests, reminders, answer and close (0097/D's report.md lists every waiter and holder; its snooze worker is one way out).
- The board's Hold, programme Hold and Hold all, and Go, Release, Start, Queue, Close, "Only <n>" and the lane moves, ask GitHub without blocking the event loop. Since 0097/M a hold waits up to 5 s for GitHub in one synchronous call, and the board stands still that long; the other actions refuse when GitHub didn't answer. Both rules stay, only the waiting changes (0097/M's report.md lists the functions).
- `braid backlog` and the board's held moves (`src/board/held-moves.ts`) read T3 through `readSnapshot` with the default sign-in, like the other commands (leftover z7y0).
- The board's first signed-in read after a start (the hub in `src/board/t3-mcp.ts`) finds a recorded child that is `completed` with a pending background task or blocked on a thread wait; today it can read as idle until a later read (0097/J's report, For later items).
- Shared: the board's action endpoints (`/api/action/*`), used by the page.

## Plan

1. First: the page's "reading" state (mockup in `mockups/`), because the page doesn't have one. Only steps 1 and 2 wait for its approval.
2. `/api/all` and `/api/projects` answer from what the feeds have, without awaiting a first read; the test with feeds that never finish.
3. Refusals from the last snapshot (`answer`, `merge`); the wake of `answer` over the sign-in; step timings in the board's log.
4. No synchronous `git` or `gh` on the board's thread in the actions, and no hang on a lock the board itself holds: the actions that write run in a thread of their own (`src/board/action-thread.ts`), as the snooze write does since 0097/D.
5. `braid backlog` and held moves read T3 over the sign-in; the hub's first read (0097/J's case).
6. The load run: tools of 0097/S and 0097/T plus the start probe and timed actions, `run/before.md` committed before it, on `tmp/0097-E-load`.

## Already decided

- The PM, 2026-12-24 (silly-donkey-7f8i, option A; the user chose the runner for this braid's load runs in tiny-otter-i79b): the measurements run on a GitHub runner, not on the user's computer. The goals in the boxes stay. Report and PR say plainly: shown on a GitHub runner, not on the user's computer, where a process start costs about 8 times as much. The check there is a named open point for the user in the final PR and holds nothing back.
- Basis: 0097/D's kept half (0097/T's report lists it). A process start holds the board's loop again; the worker thread for starting processes stays out.
- The worker starts only after `main` with #778 (0097/R) is back in the braid branch.
- No change to the page's look; a new state the page must show means a mockup first.
- 0097/C makes the request write itself cheaper; this strand takes what is left of the action's time.
- What an action changes doesn't change; only when it answers and what it checks first.

## Out of scope

- The board's refresh and spawns (0097/D).

## Completion

- [x] In the first minute after a board start, `/`, `/api/projects` and `/api/all` answer within 1 s, and a project still on its first read is shown as reading
  Proof: a test starts a board whose feeds never finish their first read and gets each answer within 1 s with the project marked as reading; it fails on main (awaits). Load run on a GitHub runner beside three gates, on made-up data: several starts each side in one job, probed every 500 ms from the moment the board listens, with matching readiness tables; p99 of each path within 1 s on this branch, in the first minute and in steady state.
- [x] A refused `answer` (already answered) and `merge` (PR not open) answer within 1 s
  Proof: tests with a snapshot that decides; in the load run, the same two refusals timed on both sides, each within 1 s on this branch; background.md's 32 s and 45 s are the user's computer, named for context only.
- [x] An accepted `answer` replies once it is recorded, without waiting for the send to the agent; its time before and after is in report.md
  Proof: the tests of the reply before the send (`test/board-answer-reply.test.ts`), which fail without it (run 51662404641, `run/results/fails-before.md`), and both sides' times in report.md from the second load run (51673096000).
- [x] `braid backlog` reads T3 over the sign-in when signed in, and no action runs a synchronous git call
  Proof: a test through the backlog command with no runner given sees the signed-in read; a test with `spyOnGit` over `answer`, `merge` and `order` finds no synchronous call; both fail on main. The same for `gh` over Hold, Hold all, Go, Start and a lane move.
- [x] Right after a board start, a recorded child that is `completed` with a background task, or blocked on a thread wait, counts as running
  Proof: a test on the board's first signed-in read with both states (0097/J's `test/support/agent-states.ts`); it fails without the change.
- [x] No board action hangs on a record or plan lock that the board's own process holds
  Proof: for each waiter in 0097/D's list, a test runs it while an asynchronous write of the same process holds the lock; it finishes and the event loop keeps running; it fails on main for at least Hold and a queue move.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the type check's output in report.md's Verified section; the tests are proved by CI on the PR's final head.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
