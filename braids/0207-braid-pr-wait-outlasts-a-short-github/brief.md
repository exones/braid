---
id: '0207'
title: "braid pr wait outlasts a short GitHub failure"
status: Planned
labels: ["kind:story", "tier:S", "sprinter"]
dependencies: []
delivery: epic
---

## Goal

`braid pr wait` keeps waiting when GitHub doesn't answer for a moment, so a sprinter or worker doesn't lose one of its few CI waits to one slow call.

## Start here

- `src/commands/pr-wait.ts`, the loop in `prWaitCommand`: the two returns with code 2 after `gh pr view`, one for an error or a non-zero exit, one for an answer that can't be read (`viewOf` gives null).
- `src/board/timeout.ts`: `timedOut` and `notInstalled`, to reuse. `src/board/github.ts`: `runGh`; one call is killed after 30 seconds.
- `src/commands/wait.ts` (`braid ci`, `braid wait`): it already goes on after a failed read (`unread`), so it needs no change. It shows how the output names a failed read.
- `test/pr-wait.test.ts`: "exit 2 with the reason when there is no such PR, or it is closed or merged" and "malformed gh answers are exit 2, never a throw".

The cause: every failed read ends the wait at once with exit 2; nothing is tried again. Reported on 2026-12-26 from another project (leftover 2026-12-26-3g89): twice in a row the wait ended with "no answer: gh could not read PR ...: spawnSync gh ETIMEDOUT", the second time 72 seconds into its 20 minutes, while the checks were still running and `gh pr checks` answered right after. Read in the code on `main` at 154ae21d, not reproduced.

## Change

1. A failed read (a timeout, a network or server error, an answer that can't be read) counts as "not known yet": it is tried again at the next poll, within the wait's own time limit.
2. Five failed reads in a row end the wait with exit 2; the output names the last error and how many reads failed. One good read sets the count back to zero.
3. An error that trying again can't cure ends the wait at once with exit 2, as today: no such PR or repository, not signed in, no permission, `gh` not installed. An error the code doesn't recognise is tried again.
4. When the time limit passes during failed reads, the answer is exit 3, as for any wait that ran out, and the output says that GitHub could not be read at the last poll. This also holds when no read has worked yet.
5. The other answers stay as they are: green, failed, closed or merged, wrong item, head moved, a check that never reports.
6. `docs/cli.md` (`braid pr wait`) and `docs/decisions.md` (D131) say what exit 2 now means.

Expected size: about 40 lines of code and 80 of tests.

## Already decided

- The user, 2026-12-26: go for the small fix of `braid pr wait` now ("1 a").
- The PM, 2026-12-26: five in a row, instead of trying until the time limit, because a real outage should reach the PM within about four minutes and not after twenty.
- The exit codes and their meaning for the caller stay; no new option.

## Out of scope

- `braid ci`, `braid wait`, `braid accept` and the board's own reads of GitHub.
- The braid skills: their text on the exit codes stays true.

## Completion

- [ ] One failed read (a timeout, a server error, an unreadable answer) followed by a green read ends with exit 0
  Proof: a test for each, red without the change.
- [ ] Five failed reads in a row end with exit 2, naming the last error and the number of tries; a good read in between starts the count again
  Proof: tests with four failures, a good read and four more, and with five in a row.
- [ ] No such PR, not signed in and `gh` not installed still end at once with exit 2
  Proof: tests that count the calls to `gh`: one.
- [ ] A time limit that passes during failed reads ends with exit 3 and says GitHub could not be read
  Proof: a test.
- [ ] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked.
- [ ] CI's full suite is green on Windows and Ubuntu at the final head; it stands in for the local gate
  Proof: the run's link.
- [ ] report.md written, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.

## Plan

1. Tests first in `test/pr-wait.test.ts`, run red as the one test file on this computer (without the change).
2. In `src/commands/pr-wait.ts`: a count of failed reads in the loop, and `cantPass` for the errors that end the wait at once (reusing `noGithub` and `rateLimited` from `src/board/ghfailure.ts`).
3. `docs/cli.md`, D131; report.md; draft PR, then ready.

## Autonomy

The project default. No local test suites, builds or gates beyond what BRAID.md allows a worker: CI stands in. Don't install braid on this computer. Stop no process you didn't start.
Reviewer for now: Claude_Everix / claude-sonnet-5-6 / effort=medium, instead of the one in BRAID.md (the user's choice until about 2027-01-03).
