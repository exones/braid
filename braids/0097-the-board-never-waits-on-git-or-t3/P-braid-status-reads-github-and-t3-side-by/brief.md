---
id: '0097/P'
title: "braid status reads GitHub and T3 side by side"
status: Planned
labels: ["kind:story", "tier:M"]
dependencies: ['0097/M', '0097/O', '0097/Q']
order: 52
---

## Goal

`braid status <n>`, and the commands that share its read (`next`, `start`, `launch`, `accept`, `drop`), ask GitHub and T3 at the same time instead of one after the other, so the user and the agents wait only for the slower one. What a command decides, and what it says when one of them doesn't answer, stays the same.

One timed `status 0097` on 2026-12-24, on `main` before 0097/O, took 12.3 s: two `gh pr list` calls one after the other (0.8 s and 2.5 s), then T3 (7.1 s, about 2 to 3 s expected with 0097/O), then Git (about 1.6 s). Side by side should take 2 to 3 s off each `status` (estimate).

Also, a command that falls back to the `t3` command line no longer starts a burst of processes: in the live check of 0097/O the first `status` after a failed signed-in read started 223 `t3` processes, one per recorded thread. On this computer such a burst can set off the virus protection, which stops the agents.

Expected size: about 250 lines in 7 files. If a safe limit on the processes takes more than about 120 lines, stop and propose a strand of its own.

## Start here

- `src/commands/coordinate.ts`, `read`: its `github` source is `readGithub` with the synchronous `runGh`.
- `src/board/inputs.ts`, `readInputs`: it starts GitHub and T3 together already (the board reads so), but a synchronous `gh` stops the whole process, so in the commands the T3 read gets going only after GitHub has answered.
- `src/board/github.ts`: `readGithub` (cache, memory, `noteSignedOut`, `explain`) and `readGithubAsync` (no cache, no signed-out note); `readPrStates` and `readPrStatesAsync` in the same way. `src/board/ghcache.ts`: the shared cache file.
- `src/board/accepted-prs.ts`: `withAcceptedPrs` and `withAcceptedPrsAsync`.

## Change

- `read` asks GitHub without blocking the process, with the same cache, notes, limits and rate-limit text as today, so the T3 read runs meanwhile.
- When GitHub's first read needs both lists (every PR and the open ones), they are asked at the same time where one doesn't depend on the other's answer. No call more than today.
- After a failed signed-in read, a command starts at most about 20 `t3` processes in all, a few at a time. `t3 thread list` already names the threads at work in the project, so look first at which recorded threads need their own `t3 thread show` at all (`src/board/t3.ts`: `recorded`, `checkers` and the `pool` of 6; `src/t3/live.ts`; `src/commands/clean.ts`, which asks about old records one by one). A thread left unasked is never read as idle or gone: a command that decides (`accept`, `launch`, `drop`, `clean --yes`) counts it as unread and keeps or refuses as today, and the output says how many weren't asked. The command's own item comes first.
- Look at `readItem` (`clean <id>`) and at `list`, `list --open` and `view` for the same wait; change them only where it is as small. Say in report.md which commands gained and which were left, with why.
- Shared: `readGithub` and `withAcceptedPrs`, used by every command that reads PRs, and `readInputs`, shared with the board.

## Already decided

- The PM, 2026-12-24 (with lucky-monkey-astw): a small strand of 0097 after 0097/N and before 0097/E, because the user said braid's speed bothers them a lot.
- The PM, 2026-12-24 (ancient-ribbon-0rll, the live check of #750): the limit on the processes belongs to this strand. `main` before 0097/O had the same burst.
- The rules of 0097/M stay: a command that decides from a PR refuses, changes nothing and names the reset time when GitHub didn't answer; a hold always works and waits at most 5 s.
- GitHub's hourly limit is shared by all agents: the number of `gh` calls doesn't grow, except that a command, `accept` too, may make at most one more, and only when GitHub fails (refused, cut off or signed out); the two lists stay side by side (the PM, 2026-12-24, bumpy-robot-irdx).
- The PM, 2026-12-24: this strand starts before 0097/R (The faster commands go into main without the board's part) is merged and runs beside it, so it no longer depends on it. It stays away from the record writer, which 0097/R is still changing: no edit in `src/braids/gitbranch.ts`, `src/braids/lifecycle.ts`, `src/commands/pauses.ts` or `test/record-trips.test.ts`. If the change needs one of them, stop with a proposal.
- The braid branch takes `main` in again only after 0097/R is merged. Don't merge `main` into this item's branch.

## Out of scope

- The board's own reads and actions (0097/E), the T3 read itself (0097/O), the record's writes (0097/N).
- Git's part of `status` (about 1.6 s): name what you see in report.md under "For later items", build nothing.

## Plan

1. `src/board/github.ts`: one list read written as steps, driven blocking (`readGithub`, unchanged) or without blocking (`readGithubBeside`); the two lists of a first read go together in the second. `src/board/ghcache.ts`: the same cache for both.
2. `read` (`coordinate.ts`) uses the non-blocking read; `accept` keeps its retry of a timed-out read.
3. A limit of 20 `t3` processes armed by a failed signed-in read (`src/board/t3.ts`, `src/t3/read.ts`): own item first, then running threads, then the newest records; an idle listed record is answered by its row; a thread left unasked is unanswered and its braid `unasked`, so the existing rules keep or refuse. `status`, `next`, `launch`, `start`, `drop`, `accept`, `clean` and `list --open` say how many weren't asked. `hold` and `release` (`pauses.ts`, 0097/R's) stay as they are.
4. `readItem`, `list`, `view`: looked at, changed only where as small.
5. Tests: fake `gh` and `t3` programs that each wait for the other, the `gh` call counts, the process counts with 220 records and a failing sign-in.

## Completion

- [x] In `status`, `next`, `launch` and `accept` the T3 read starts before GitHub has answered, and GitHub's answer isn't waited for before T3 is asked
  Proof: a test with a `gh` and a T3 that each answer only once the other was asked: every command finishes; red before the change (shown in CI on the old source, by a throwaway draft PR). Result: red on `e203ae95` (runs 51524595937 and 51539406154), green on `d11b12e3` (run 51539442850), Windows and Ubuntu.
- [x] The `gh` calls of each of these commands are no more than before, with a cold and a warm cache; only when GitHub fails (refused, cut off or signed out) may a command, `accept` too, make at most one more
  Proof: a test that counts them per command against the counts on the old source; for a failing GitHub, the test "a failing GitHub costs at most one gh call more than the lists in turn, refused, cut off or signed out" counts them against the lists asked in turn, as on the old source. Result: on `e203ae95` the count test passes, `launch` included (run 51539406154), and on `d11b12e3` it and the failing-GitHub test pass (run 51539442850), both on Windows and Ubuntu.
- [x] A refused, cut-off or signed-out GitHub gives the same refusals, notes and exit codes as before
  Proof: the refusal tests of 0097/M (`test/lookup-bound.test.ts`) pass unchanged in what they assert; report.md names each test that changed and why. Result: `test/lookup-bound.test.ts` is unchanged and passes on `d11b12e3` (run 51539442850); no existing test changed.
- [x] After a failed signed-in read, no command starts more than about 20 `t3` processes, and no thread left unasked is read as idle or gone
  Proof: tests with 220 recorded threads and a sign-in that fails, for `status`, `accept`, `launch` and both forms of `clean`: they count the processes, and a working thread among those not asked keeps its folder, blocks the merge and shows as unread; the count is red before the change. Result: green on `d11b12e3` (run 51539442850); on `e203ae95` the process counts of `status`, `accept`, `launch` and both forms of `clean` are red (run 51539406154).
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] CI's full suite is green on Windows and Ubuntu on the final code (local tests stopped by the user on 2026-12-23)
  Proof: the CI runs of the PR's head, linked in report.md. Result: run 51539442850 on `d11b12e3`, green on both systems, linked in report.md.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
