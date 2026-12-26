# 0210: The Windows tests run on three machines at once

PR: https://github.com/exones/braid/pull/825

## What changed

- On Windows with Node.js 26 the full suite runs as three jobs. `verify (windows-latest)` keeps its name and is part 1: docs gate, typecheck, build, Pester, a third of the test files and the package proof. `verify windows part 2 of 3` and `part 3 of 3` run the other two thirds.
- Part 1 ends by reading the other parts' jobs of the same run attempt (`scripts/Wait-WindowsParts.ps1`), waits at most 15 minutes and is red unless each passed with its tests run.
- `scripts/Verify.ps1 -Full -Part i/n` is one machine's share; `scripts/Test-Node.ps1` does the `--test-shard` split itself, prints the files and fails a part with none.
- No job has `needs:` (GitHub reports such a job only when its needs are done, later than `braid pr wait` allows), no new permission or setting. Ubuntu, and Windows on Node.js 24 by hand, run as before.

## Why

A Windows run took up to 71 minutes, 63 of them Node tests.

## Timings

Job start to job end, minutes, UTC on 2026-12-26. "Push to green" is from the push (or the run's creation, for the earlier runs) to the end of `verify (windows-latest)`.

Before (one Windows job; the last five full runs named in the brief, matched by their durations):

| Run | Windows job | Minutes | Waited for a machine |
| --- | --- | --- | --- |
| 51941228977 | 11:28:53 to 12:39:58 | 71.1 | 2 s |
| 51943310645 | 11:48:07 to 12:52:10 | 64.1 | 2 s |
| 51943377727 | 11:49:13 to 12:53:52 | 64.7 | 28 s |
| 51944625194 | 12:00:36 to 13:06:08 | 65.5 | 3 s |
| 51947163085 | 12:23:15 to 13:04:41 | 41.4 | 1 s |

After, the two full runs of the PR:

| Run | Part | Start to end | Minutes | Own work done | Waited for a machine |
| --- | --- | --- | --- | --- | --- |
| [51953928321](https://github.com/exones/braid/actions/runs/51953928321) (4d85a83) | 1 | 13:23:51 to 13:49:21 | 25.5 | 13:47:44 | 2 s |
| | 2 | 13:23:51 to 13:38:14 | 14.4 | 13:38:10 | 2 s |
| | 3 | 13:23:51 to 13:49:12 | 25.4 | 13:49:08 | 2 s |
| [51956986290](https://github.com/exones/braid/actions/runs/51956986290) (99d08f2) | 1 | 13:52:14 to 14:14:53 | 22.7 | 14:07:39 | 57 s |
| | 2 | 13:52:40 to 14:04:30 | 11.8 | 14:04:27 | 83 s |
| | 3 | 13:51:24 to 14:14:23 | 23.0 | 14:14:19 | 7 s |

| Full run | Push | Windows green | Push to green |
| --- | --- | --- | --- |
| 51953928321 | 13:23:40 | 13:49:21 | 25.7 |
| 51956986290 | 13:51:13 | 14:14:53 | 23.7 |

Part 2 was much shorter than part 3 (11.8 and 14.4 against 23.0 and 25.4); the split is by file count and was not tuned for it. Part 1 waited about 1.5 minutes for part 3 in the first run and about 7 minutes in the second. Two runs are all that was measured.

## Completion

### Every test that ran on Windows before still runs, exactly once

Run 51953928321 (merge of 4d85a83 into 57dea0c):

- The parts printed 82, 82 and 81 files: together 245, none twice, equal to `git ls-tree` of the test files under `test/`.
- Tests 1003 + 1070 + 1117 = 3190; `verify (ubuntu-latest)` of the same run: 3190. Fail 0 everywhere.
- Skipped on Windows (3): "a skip-worktree file that can't be looked at keeps the folder", "a new file that can't be read by its name keeps the folder, also an empty one", "a SIGTERM to braid gate ends the gate's processes and releases the slot".
- Skipped on Ubuntu (6): "on Windows the ACL is set with another whoami first on PATH", "a batch file that forwards its arguments gets them as given, …", "a failed look for a killed gate's command keeps the slot held, …", "on Windows a quoted PATH entry counts", "on Windows t3RunnerWith reads no t3 as ENOENT, …", "clean says a worktree is still in use and keeps it (Windows holds a working directory)".
- Pester ran in part 1 only (238 passed, 2 skipped, as on Ubuntu) and the package proof in part 1 only.
- A part with no test file fails: `test/pester/Test-Node.Tests.ps1`, "fails before node starts for 6/6" and its neighbours, which run in part 1.

### `verify (windows-latest)` is red when any part is

- Red: [run 51956940070](https://github.com/exones/braid/actions/runs/51956940070) (68327b7, one test broken on purpose in `test/banned-words.test.ts`, part 2). `verify windows part 2 of 3` failed; part 1's own `Verify` step passed (1001 of 1003 tests, 2 skipped) and its step "Other Windows parts" failed with "verify windows part 2 of 3 ended failure".
- Green again with the test taken out: [run 51956986290](https://github.com/exones/braid/actions/runs/51956986290) (99d08f2).
- Cancelled, skipped, timed out, not run, unfinished, missing and unreadable were not run on GitHub. The condition is "status completed, conclusion success and the `Verify` step success, else red or wait", and `test/pester/Wait-WindowsParts.Tests.ps1` covers each. Cancelling the run cancels part 1 too, which is not a success.
- **One exception** (from GitHub's documentation, not run): re-running only the job of part 2 or 3 after part 1 passed does not run part 1 again, so `verify (windows-latest)` stays green even if that part then fails. After re-running a single part, re-run all jobs. It is said in `docs/development.md`, the workflow comment and D0210.1.

### The Windows check is faster

The tables above.

### The fast path and `braid pr wait` work as before

- `braid pr wait 825 --head 99d08f2…` ended with exit 3 at its 20-minute limit, then exit 0, "green at 99d08f2". At 4d85a83 it ended with exit 0.
- Fast path: the commit that adds this report changes only `braids/`, on the green head 99d08f2. Its run is the proof; the result is in the PR text.

## Docs

- `docs/development.md`: updated (the split, its limits and cures, one part by hand).
- `docs/decisions.md`: updated (D0210.1).
- `README.md`, `docs/getting-started.md`, `docs/cli.md`, `docs/board.md`, `docs/autonomy.md`, the CLI's help text, `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md`: unchanged, nothing in them is made untrue.

For later items: none. (`BRAID.md`'s "20 to 35 minutes" for a CI run holds again with these timings.)

Needs the user: none

## Impact

- components: CI's `verify` job now takes three Windows machines on each full run and adds the checks `verify windows part 2 of 3` and `part 3 of 3`. `braid pr wait`, `accept`, `handover` and the fast path read only the `ci` names, which are unchanged; the board and `ci: all` read every check, so the two part checks show there too.
- components: `scripts/Test-Node.ps1` now applies `--test-shard` itself. Searched `rg "Test-Node|test-shard"`: its callers (`npm run test`, `scripts/Verify.ps1`) pass no shard except the new `-Part`.
- docs: `docs/development.md` and D0210.1, as above.

## Verified

- Worker gate (`braid gate`, typecheck): exit 0 before the first push.
- CI, both `ci` checks green at 99d08f2: run 51956986290.
- Every test once, the red proof and the timings: the runs linked above (job logs); log entries of 2026-12-26.
- `-Part` reaches `Verify.ps1` on the runner: the parts' logs say `verify: full, part 1/3`, `2/3` and `3/3`.

## Assumed or not checked

- assumed: the single-part re-run behaviour above, from GitHub's documentation.
- assumed: a cancelled, skipped or timed-out part reads so in the jobs list; only the condition and its tests cover them.
- inferred: "Re-run failed jobs" works with this wait, from the carried-over job lists of two other runs with a second attempt; not tried on this workflow.
- Not run: `workflow_dispatch` (Windows on Node.js 24, unsplit) and the push run on `main`.
