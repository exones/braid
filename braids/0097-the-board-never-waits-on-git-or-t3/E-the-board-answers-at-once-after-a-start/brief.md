---
id: '0097/E'
title: "The board answers at once after a start and on a refused action"
status: Planned
labels: ["kind:story", "tier:M", "experiment"]
dependencies: ['0097/C', '0097/D', '0097/S', '0097/T']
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

- First find where an action's time goes: time each step of `answer`, `merge` and `order` (request write, wake, GitHub) in the board's log on the busy machine.
- `/api/projects` and `/api/all` answer with the snapshots they have, and a project still on its first read says so, instead of awaiting it; `/` never waits on a feed.
- An action first checks what the board's last snapshot already knows (the request is answered, the PR isn't open) and refuses at once; the full check still runs when the snapshot can't decide.
- The `answer` action's wake goes over the sign-in when signed in (as 0097/A does for the CLI) and doesn't hold the reply once the answer is recorded, if the page doesn't need the wake's result to show (check what it shows from `woken` and `wake`).
- The synchronous git calls left in the request writes that actions run become asynchronous (0097/D's report.md lists them; 0097/C held those files).
- No action waits synchronously for the `braid-requests` lock, or a programme's plan lock, while an asynchronous write of the same process may hold it: both then hang for up to 60 s and the action fails with "is locked". On main that can happen to Hold, Go, Release, queue moves, Backlog and Drop against the Done recorder, wake marks, T3 requests, reminders, answer and close (0097/D's report.md lists every waiter and holder; its snooze worker is one way out).
- The board's Hold, programme Hold and Hold all, and Go, Release, Start, Queue, Close, "Only <n>" and the lane moves, ask GitHub without blocking the event loop. Since 0097/M a hold waits up to 5 s for GitHub in one synchronous call, and the board stands still that long; the other actions refuse when GitHub didn't answer. Both rules stay, only the waiting changes (0097/M's report.md lists the functions).
- `braid backlog` and the board's held moves (`src/board/held-moves.ts`) read T3 through `readSnapshot` with the default sign-in, like the other commands (leftover z7y0).
- The board's first signed-in read after a start (the hub in `src/board/t3-mcp.ts`) finds a recorded child that is `completed` with a pending background task or blocked on a thread wait; today it can read as idle until a later read (0097/J's report, For later items).
- Shared: the board's action endpoints (`/api/action/*`), used by the page.

## Already decided

- No change to the page's look; a new state the page must show means a mockup first.
- 0097/C makes the request write itself cheaper; this strand takes what is left of the action's time.
- What an action changes doesn't change; only when it answers and what it checks first.

## Out of scope

- The board's refresh and spawns (0097/D).

## Completion

- [ ] In the first minute after a board start, `/`, `/api/projects` and `/api/all` answer within 1 s, and a project still on its first read is shown as reading
  Proof: a test starts a board whose feeds never finish their first read and gets each answer within 1 s with the project marked as reading; it fails on main (awaits). Live: an isolated board started on a copy of the real data under load, probed every 500 ms from the moment it listens, with a readiness table, on main and on this branch.
- [ ] A refused `answer` (already answered) and `merge` (PR not open) answer within 1 s
  Proof: tests with a snapshot that decides; live, the same two refusals timed against an isolated board under load, against background.md's 32 s and 45 s.
- [ ] An accepted `answer` takes at most half of today's time on the same load
  Proof: the step timings before and after in report.md, five answers each side on an isolated board with its own scratch record branch, the same load band (readiness table); today's 22 to 27 s is the reference, the before side is re-measured.
- [ ] `braid backlog` reads T3 over the sign-in when signed in, and no action runs a synchronous git call
  Proof: a test through the backlog command with no runner given sees the signed-in read; a test with `spyOnGit` over `answer`, `merge` and `order` finds no synchronous call; both fail on main. The same for `gh` over Hold, Hold all, Go, Start and a lane move.
- [ ] Right after a board start, a recorded child that is `completed` with a background task, or blocked on a thread wait, counts as running
  Proof: a test on the board's first signed-in read with both states (0097/J's `test/support/agent-states.ts`); it fails without the change.
- [ ] No board action hangs on a record or plan lock that the board's own process holds
  Proof: for each waiter in 0097/D's list, a test runs it while an asynchronous write of the same process holds the lock; it finishes and the event loop keeps running; it fails on main for at least Hold and a queue move.
- [ ] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [ ] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [ ] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
