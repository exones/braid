---
id: '0097/J'
title: "The signed-in T3 read finds every agent the command line finds"
status: Planned
labels: ["kind:story", "tier:L"]
dependencies: ['0097/A', '0097/I']
order: 32
---

## Goal

Signed in to T3, `braid accept`, `next`, `start`, `launch`, `drop` and `clean` find every agent that `main` finds, and what they can't read is "unread", never "nothing running". The live check of 0097/A (CLI reads T3 over the sign-in) on 2026-12-23 found four faults; an agent that is missed can lose its work, so 0097/A doesn't go into `main` before this.

Expected size: about 500 lines in 8 files, most of them tests.

## Start here

- `src/t3/read.ts`, `readSignedIn` (0097/A): `listLive`, `listProject`, and `show`, which returns early for a thread that isn't `working` and then doesn't count it in `tally.answered`.
- `src/board/t3.ts`: `working` (the one rule for what runs), `unfinished` (the refusal "N of M thread shows didn't finish"), and `readFresh`, the command-line read.
- `src/board/t3-mcp.ts`: `LIVE_STATUSES` has no `completed`, so `listLive` leaves out a finished thread that still has a background task or waits on a thread; `pages` stops after `MAX_PAGES` and returns what it has. `listUnsettled` and `listEvery` are the wider lists.
- `src/t3/live.ts`, `liveThreads` (clean): the same 100 pages, but it answers with a `why`.
- `docs/board.md`, "What runs": the states that count as running.
- `src/commands/coordinate.ts`, `readAgents`; `test/t3-cli-signed-read.test.ts`; `test/fixtures/t3-mcp-mock.ts`.

### What the live check found (at da850e77; `src/t3/read.ts` is the same at bbcec3c43)

It ran 16 agent situations × 4 commands × 3 ways (`main`, the command line, signed in) against a stub T3 server the CLI signs in to, with stand-ins for `gh` and `t3`. Apart from this table the decisions match `main`.

| Running agent | `main` | Signed in |
| --- | --- | --- |
| None: the item's recorded child has finished (`completed` or `idle`) | `accept` merges | `accept` refuses: "1 of 1 thread shows didn't finish" |
| Recorded child, `completed` with a background task or blocked on a thread wait | `start` refuses: running | `start` creates the branch; `launch` goes ahead; `next` offers the strand |
| Launched worker, same state | `drop` refuses: work under way | `drop` records it as Dropped; `status` shows no thread |
| Top-level worker, same state, but settled | `accept` refuses | `accept` merges |
| A thread titled for another braid, in this item's checkout | `next`, `start` and `launch` say running | they go ahead, also by the command line |
| A running worker beyond page 100 of the list | not compared | `accept` merges |

- Causes: only live statuses are listed, a subagent outside that list reads as idle, and a scoped read (`only`) skips the settled threads.
- For the thread titled for another braid, the fixture had T3 report a checkout whose folder didn't exist; try it with a real folder too.
- Already so on `main`: `start` and `launch` go ahead when T3 can't be read, and `start` prints nothing about it; `next`, `start` and `launch` ignore a running, untitled thread whose own read fails.

## Change

- **1. A finished recorded thread counts as answered.**
- **2. Every running state is found:** a recorded child that is `completed` with a pending background task, or blocked on a thread wait, and a settled top-level worker in that state.
- 1 and 2 go in one commit: 1 hides 2. With only the count fixed, `accept` merged while the child still had a background task.
- **3. A thread titled for another braid that works in this item's checkout** is found by `next`, `start` and `launch`, signed in and in the command-line fallback.
- **4. A thread list cut off after 100 pages is unread**, not complete, in every reader that uses `pages`.
- A recorded thread that T3 lists nowhere is read by its id; one T3 can't answer for is unread. On an unread read each command decides as `main` does when T3 can't be read, and says what was unread; `start` says it too, where it is silent today.
- Shared: `pages`, `listLive`, `listProject`, `listUnsettled` and `listEvery` in `src/board/t3-mcp.ts`, used by the board's signed-in read, the thread tidier and `braid clean`; `working` and the snapshot in `src/board/t3.ts`, used by the board and every command above.

## Already decided

- The PM (2026-12-23): the rule in the goal; tier L; 1 and 2 together; the test table below. `main`'s answer decides what is right.
- The measure of speed stays 0097/A's: seconds in a large project. When finding every agent needs a wider list, say in the report what it costs; correct comes before fast.
- What 0097/A keeps: no T3 call after the limit, the command-line fallback, its limits.
- Tests and trials never touch the real T3 sign-in, the real T3 threads or the real board: a stub server, a replaced secret store, stand-ins for `gh` and `t3`, and no `braid board service` command in any form.
- 0097/B (braid clean ends in seconds, #656) and 0097/D (The board's event loop never blocks, #676) wait for this strand and are checked against it afterwards; don't edit their branches.
- The coordinator takes `main` into the braid branch, not this strand.
- The PM (2026-12-23, clever-lantern-9nte), for `braid clean`: the `holder` function in `src/commands/clean.ts` stays as it is. When T3 can't be read, `holder` takes that as no running thread, so clean still removes a merged item's worktree; 0088/K (braid clean never removes a folder an idle T3 thread still has) closes that gap through T3's own database. In the table, the clean cells with an unreadable T3 keep `main`'s answer, and report.md names them as a known gap that 0088/K owns.
- Still this strand's for clean: an incomplete read (a list cut off after 100 pages, a refused thread read, a passed limit) reaches clean as "T3 could not be read", never as a complete list without running threads; signed in, clean finds the same running agents as `main`.

## Out of scope

- `memoT3` and `noting` in `src/commands/clean.ts` dropping the abort signal (0097/G); any change to what `working` counts as running.
- An untitled running thread whose own read fails, ignored by `next`, `start` and `launch` on `main` too: fix it only if it comes for free, else name it under For later items.

## Failure modes

- An agent works and a command says nothing runs: a second worker on one branch, a merge under a running worker, a dropped strand with an agent on it, a deleted checkout.
- T3 answers in part (a page missing, one read refused, the limit reached) and the part is taken as the whole.
- The other way round: a finished agent blocks `accept` for good.

## Plan

1. The state × command table first (`test/support/agent-states.ts`, one test file per way), run on `main` in a scratch checkout for the expected column, and on 0097/A for the faults.
2. `src/t3/read.ts`: one list of the whole project, subagents included, instead of the live and unsettled lists; the snapshot judges it as the command line's; a thread the list shows finished is answered without a read, one the list doesn't name is read by id, a refused read falls back.
3. `src/board/t3.ts`: a braid's read shows running threads titled for another braid; a refused `thread show` is unanswered (`T3.unanswered`), "no such thread" is an answer; `t3Note` for the commands that go on.
4. `pages` throws after 100 pages. `start`, `launch`, `drop` and `clean` say what was unread.
5. Tests per reader of `pages`, call counts against the stub (`run/calls.mjs`), docs, D0097.2.

## Completion

- [x] Each agent state gives the same answer signed in and by the command line as on `main`, for `start`, `launch`, `next`, `drop`, `accept` and `clean`
  Proof: one table test, state × command, run signed in (the MCP mock) and by the command line (a runner double) on the same threads, with `main`'s answer as the expected column. States: running; waiting; `completed` with a pending background task; `completed` and blocked on a thread wait; a settled top-level worker with a background task; a child of a child that runs; a watch on a PR with checks pending, and with checks finished; finished with nothing pending; archived; not known to T3; its read refused. The expected column is taken by running the table on `main`'s code, and the log says how. A cell that differs from `main` on purpose is named in the report with its reason.
- [x] Each of the four faults has a regression test that fails on 0097/A's code
  Proof: the tests run against bbcec3c43 fail for each fault and pass after the change; both results in the log.
- [x] A thread titled for another braid in this item's checkout stops `next`, `start` and `launch`, signed in and in the fallback
  Proof: tests for both ways, with a real folder; without such a thread the same commands go ahead.
- [x] An incomplete read is never "nothing running": a list cut off after 100 pages, a refused thread read and a passed limit each make the read fall back or count as unread, and the command says what was unread
  Proof: a test per case and per reader that uses `pages`, the board's included.
- [x] The read is still quick
  Proof: the number of T3 calls per command against the stub server for a large project (hundreds of threads), before and after, and the size of the list each needs. A timed run on real T3 is left to the coordinator: T3 marks a finished child's result as delivered when it is read.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
