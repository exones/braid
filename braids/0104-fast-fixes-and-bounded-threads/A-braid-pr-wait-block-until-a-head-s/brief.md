---
id: '0104/A'
title: "braid pr wait: block until a head's checks finish"
status: To Do
labels: ["kind:task", "tier:M"]
dependencies: []
order: 10
---

## Goal

`braid pr wait <number> [--head <sha>] [--timeout <minutes>]` blocks until every check on the PR's head has finished, prints one line per check, and exits 0 (all green), 1 (a check failed), 2 (no answer), 3 (timeout) or 4 (the head moved). Agents that can't watch a PR (fix coordinators, workers) call it once instead of sleeping and polling in a turn.

Expected size: about 350 lines in 5 files (command, CLI wiring, tests, docs/cli.md, decisions).

## Start here

- `src/commands/wait.ts`: `braid wait <number>`, the braid branch's CI wait; reuse its `GhRunner`, sleep and clock injection, poll interval, start limit and exit-code style.
- `src/board/github.js` (`runGh`) and `src/commands/coordinate.ts` (`ciChecks`, `ciAll`): how `gh` is run and how `ci` names from `BRAID.md` are read.
- `test/` files for `braid wait`: how `gh` is faked there.
- `docs/cli.md` (the `braid wait` row) and `docs/decisions.md` (D71, D91, D117).

## Change

- A new `braid pr wait` command (new file under `src/commands/`, wired in `src/cli.ts` with its usage line and help).
  - Reads the PR's head with `gh` (`gh pr view <n> --json headRefOid` or the API); without `--head` it waits on the head it finds first.
  - Polls the head's checks inside the command (about every 15 s, injectable for tests) until none is queued or in progress. With `ci` names in `BRAID.md`, each named check must also have reported; one that never starts within 5 minutes is a failure-to-answer (exit 2). With `ci: all`, every reported check.
  - It waits until every check has finished, then exits 1 if any failed (the spec: "blocks until every check on that head has finished"). It prints one line per check: name, conclusion, link.
  - If the PR's head moves away from `--head` (or the first head seen) while waiting, it prints both heads and exits 4.
  - `--timeout` minutes, default 20; on timeout it prints the checks still running and exits 3. A closed or merged PR, or a `gh` error, is exit 2 with the reason.
- Tests with `gh` faked: green, failed, timeout, moved head, plus no PR and a `ci` name that never reports.
- `docs/cli.md`: a row for `braid pr wait`; `docs/decisions.md`: a new decision next to D91: the blocking wait is for agents that can't watch a PR, PR watches stay for top-level coordinators, default timeout 20 minutes and why.

## Already decided

- Exit codes as in the Goal; they follow `braid wait`'s 0 to 3 and add 4.
- Default timeout 20 minutes, so a hold or a message to a waiting agent is delayed at most that long.
- Uses `gh` only (no new dependency); runs the same on Windows and Ubuntu.
- It reads only; it never merges, re-runs or comments.

## Out of scope

- Skill text (0104/E) and the board.
- Changing `braid wait <number>`.

## Completion

- [x] `braid pr wait` waits on one head's checks and answers 0 green, 1 failed, 2 no answer, 3 timeout, 4 moved head, printing one line per check
  Proof: new tests with `gh` faked cover green, failed, timeout, moved head, no PR and a `ci` name that never reports; each fails if the exit code or the per-check lines are wrong (shown by breaking one on purpose once, noted in the log).
- [ ] The command works the same on Windows and Ubuntu
  Proof: CI green on both `verify` jobs of the PR.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged (at least docs/cli.md, docs/decisions.md, the CLI help).
- [x] The gate command from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [x] report.md written: what changed, why, validation, anything open, with the Verified and Assumed or not checked sections
  Proof: report.md in the PR.

## Plan

- New `src/commands/pr-wait.ts`: poll `gh pr view <n> --json state,headRefOid,statusCheckRollup` every 15 s (injectable gh, sleep, clock); one call gives state, head and every check with its link.
- `src/cli.ts`: `braid pr wait` dispatch (errors are exit 2) and a help line; `braid pr` with anything else prints the usage.
- `test/pr-wait.test.ts` with `gh` faked; docs/cli.md row and decision D131 next to D91.
