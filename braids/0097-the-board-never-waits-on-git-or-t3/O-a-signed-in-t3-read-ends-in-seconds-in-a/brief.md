---
id: '0097/O'
title: "A signed-in T3 read ends in seconds in a large project"
status: Planned
labels: ["kind:story", "tier:M"]
dependencies: ['0097/B']
order: 49
---

## Goal

Signed in, braid's commands learn in a few seconds which agents run, also in a project with thousands of threads, for the user and the agents who wait on `status`, `launch`, `accept` and `clean`. Today the read over the sign-in runs out of its 20 s there, the `t3` command line then runs out of its 60 s, and every thread shows as "?".

Expected size: about 250 lines in 7 files.

## Start here

- Measured on 2026-12-23, read-only, one call each:
  - T3 cuts a page of `t3_thread_list` by its size: asked for 100 rows it gave 22 (`nextCursor` 1022 from 1000); asked for 20 it gave 18. The answer also has `total`, and the cursor is an offset.
  - The large project has 1991 threads, this one 1350, all projects together 3462. At 22 rows a page that is about 90, 61 and 157 calls. 157 is over `MAX_PAGES` (100), which is the "cut off: too many pages" of `clean`.
  - This project's read took 15.49 s for about 61 calls, so about 0.25 s a call; about 90 calls then need about 23 s, over the 20 s budget.
  - The large project has 82 threads that are no subagent (about 4 pages), 57 unsettled ones (3 pages) and 20 live ones (2 pages).
- `braid list --open` took 49 and 52 s in this project, twice in a row (the PM, 2026-12-23). On `main`, `readThreads` (`src/commands/coordinate.ts`) always reads T3 with the `t3` command line, whose thread list alone takes about 50 s here (`src/t3/read.ts`, header); inferred: that is nearly all of it, since the second run had GitHub's answer kept. From GitHub it asks the 500 newest PRs, the open ones when that list is full, and one call per accepted or started item neither the lists nor the kept files know.
- `src/board/t3-mcp.ts`: `pages` (one page after the other, `PAGE`, `MAX_PAGES`), `listProject`, `listEvery`, `listLive`, `listUnsettled`.
- `src/t3/read.ts`: `readSignedIn` reads `listProject` whole; `named` then drops the subagents, and `show` uses the rows to skip reading a thread that is idle.
- `src/t3/live.ts`: `signedInThreads` reads `listEvery`; `src/commands/coordinate.ts` `readItem` uses it for old records of other braids.
- `src/board/t3.ts`: `snapshotOf`, `working` (a `completed` thread with a pending background task, or blocked on a thread wait, works too).
- 0097/J's report.md: the agents a shorter read once missed, and `test/support/agent-states.ts`.

## Change

- The signed-in read of a command asks T3 for what its question needs, not for every thread the project ever had. The starting proposal: the project's threads that are no subagent (titles, idle coordinators), its unsettled ones and its live ones, both with subagents, side by side; the item's own recorded threads that none of them names are read by id.
- First find out whether these lists together name every thread that works by `working`'s rule: can T3 mark a thread settled while it runs, waits, is blocked on a thread wait or has a pending background task? Use T3's published source or 0097/J's evidence and cite it. If a gap is left that a read by id doesn't close, stop with a proposal; one candidate is to read the whole list with several pages at once, by offset, checked against `total`.
- `list --open` reads T3 over the sign-in first, the command line as fallback, within the same limit. 0097/M (Everyday reads stop waiting for what they don't need, #740) has this change already: take its `readThreads` in `src/commands/coordinate.ts`, and what calls it, word for word, so that the two merge without a conflict.
- `clean`'s old records of other braids: a record's thread is asked by id only when these lists name it as working or can't tell. The list of every thread of all projects goes where nothing else needs it.
- `pages` counts rows against `total` instead of stopping at a fixed number of pages; a list that is cut short or whose rows don't add up stays no answer (0097/J).
- When the signed-in read still runs out of time, the note says how far it came (pages and rows of `total`), so the next cause is seen without a measurement.
- Shared: `pages`, used by the board's reads (`listLive`, `listUnsettled`, the full list) too.

## Already decided

- The PM, 2026-12-23: this comes before 0097/N, 0097/G and 0097/E, with an early PR into `main`. Fix the cause; don't raise the limits.
- `accept`, `launch` and `clean --yes` are not loosened: a running agent the read could miss counts as "can't tell", never as idle.
- T3's local database isn't read here. The lists above answer the question over the interface T3 offers, and 0088's reader isn't in `main` yet.
- This strand is built on `main`, because the early PR may carry nothing of 0097/D (The board's event loop never blocks) or later strands. Its branch is cut from `main`; the same commits go into the braid branch.
- 0097/G keeps the answers when the budget runs out and gives the reads after it a limit; 0097/K handles the case without a sign-in. Neither is built here.

## Out of scope

- What else `status` waits for: GitHub, Git and the requests.
- The board's own refresh, except what follows from `pages`.

## Completion

- [x] In a project with 2000 threads of which 20 work, the signed-in read of `status`, `launch`, `accept` and `clean <id>` makes at most 15 list calls, and no old record of another braid is read by id unless it may work
  Proof: a test with a fake T3 that cuts a page after 22 rows, gives `total` and holds 2000 threads counts the calls per command; on `main`, one real `status` with the installed version made 63 list calls in a project of about 1350 threads (measured by the coordinator, 2026-12-24); the test itself was not run on the old source (the PM, lucky-monkey-astw).
- [x] Signed in, `list --open` starts no `t3` process and marks the same braids stale as over the command line
  Proof: a test with a `t3` runner that fails when it is called, and one that compares both ways with a running thread.
- [x] The read finds every working agent the whole list finds
  Proof: `test/support/agent-states.ts` over both ways gives the same agents for each state, with subagents at depth two, recorded and unrecorded, settled and not; the source for T3's rule on settled threads is cited in report.md.
- [x] A list cut short, or one whose rows don't add up to its `total`, is no answer, and `accept`, `launch` and `clean --yes` refuse or keep as they do today
  Proof: tests with a page missing, a `total` that is larger, and a list that never ends.
- [x] A read that runs out of time says how many pages and rows it got
  Proof: a test with a slow fake T3 and a shortened budget.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] CI's full suite is green on Windows and Ubuntu on the final code
  Proof: the CI runs of the PR's head, linked in report.md.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR; it says per command what the user will notice, as an estimate until the one run in the large project at the PM's live check.
