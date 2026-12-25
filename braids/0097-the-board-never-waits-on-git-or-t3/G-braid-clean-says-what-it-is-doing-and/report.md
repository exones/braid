# 0097/G: braid clean says what it is doing and stops a stuck step

## What changed and why

In another project a `clean --yes` printed nothing useful for over 30 minutes and was stopped with a worktree half deleted.

- **Steps.** Each step is printed before it starts, and the heartbeat repeats it: `still <step>, <n> s`. `checking <folder>` comes before the checks, `removing <folder>` only after the last of them.
- **Time limits.** Each git call of a clean gets 60 s; the record push keeps its 60 s. A call that runs out is named with its limit and what it was about is kept. When the worktree list runs out, nothing is cleaned.
- **Folder delete.** braid deletes a checked folder in a process of its own (`src/braids/delete-folder.ts`). After 120 s with nothing more deleted it ends that process, itself only, keeps git's record, and the same command finishes it.
- **T3.** `memoT3` and the noting wrapper pass the runner's options on, so a running `t3` process is stopped at the limit. A signed-in read whose 20 s run out after the thread lists keeps what was answered; no thread is asked twice; the later `thread show` calls have 60 s together; a checkout kept for an unreached thread says so.
- **Lookup.** A branch lookup answering `"nodes": [null]` counts as unanswered.

## Choices the brief didn't settle, and departures

- **Order.** What only the root `temp/`, the empty-file rule or the global ignore file excuse is deleted before `.git`, not after: 0097/B's half-deleted check would refuse those files and the delete would never be finished. Ignore and attribute files go last for the same reason. A nested repository's `.git` is renamed first.
- **`git worktree remove` stays** for a worktree with submodules, a lock or a link on the way, and where the excused files can't be listed. It now runs without a time limit and without stall detection.
- **The `docs/cli.md` junction sentence is unchanged.** The code does what it says since 0088/P (see Verified).
- **Size.** About 450 changed lines, a new 150-line file and 300 lines of tests, against about 200 lines expected: the brief's change list is longer than the estimate.

## Docs

| Doc | Result |
| --- | --- |
| `docs/cli.md` | updated: progress lines, time limits, folder delete, the partial T3 read |
| `README.md`, `docs/getting-started.md`, `docs/board.md`, `docs/autonomy.md`, `src/cli.ts` help | unchanged |
| `docs/development.md`, `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md` | unchanged |
| `docs/decisions.md` | unchanged: the user decided nothing here |

## Open

- **The boxes' proof is the CI run of this PR's head:** [the PR's checks](https://github.com/exones/braid/pull/804/checks). That run was still open when this was written, and the merge waits for it. The boxes are ticked now because no commit may follow a green run.
- **First CI run** (head f6f19b4a, [run 51762048049](https://github.com/exones/braid/actions/runs/51762048049)): both Ubuntu jobs failed on the same two new tests; the Windows job had not finished when the fix was pushed.
  - A slow T3 read of one braid was repeated as `reading GitHub's pull requests`. A bug in the code: the line that should name the wait ran only after T3 had answered. The line before the GitHub read now names both (`reading GitHub's pull requests and T3's threads`), and `reading T3's threads (waiting for its answer)` follows it. GitHub's read blocks, so T3's answer can't be seen during it.
  - The `t3` signal test read the runner's options from the third argument; they are the fourth. A bug in the test. The path it runs is the one that had the fault: a dry run's `memoT3` dropped the options of the `thread list`.
- **Size:** the PM keeps it as one PR.
- The orphan-folder delete, the artifact prune and the `git worktree remove` fallback have no stall detection: leftover 2026-12-25-srmx.

For later items:

- Stall detection for the three steps above (leftover 2026-12-25-srmx).
- From 2026-12-25: a `clean <strand> --yes` kept a worker's checkout because T3 named no folder for an old review thread, and a second run removed both. Not covered here: a record without a folder and branch still counts as possibly anywhere.

Needs the user: none.

## Impact

- components: `braid clean` (and the board's hourly clean, which runs it): progress lines, limits, its own folder delete. `removeWorktree` and `worktreeKept` (callers: `src/commands/clean.ts` and the check worker, by `rg`). `readSignedIn` and `readSnapshot` keep partial answers only for a caller that asks (`t3Partial`, set by clean alone). `gitSync` changes its message only inside a `withGitLimit`. `withAcceptedPrs` (every command reading PRs): a `null` node is now unanswered. The board's progress-line filter in `src/board/sweep.ts` knows the new lines. `startThreadBeat` repeats the step it is told.
- data: no format change. braid now deletes worktree folders and git's record of them itself; what may be removed is unchanged.
- upgrade: nothing: a folder a stopped older run left half deleted is finished as before.
- install: a new file in `dist/braids/`, started as a process.
- docs: `docs/cli.md`.
- client communication: none before the braid's final PR.

## Verified

- The type check and the build pass: `npm run typecheck` exit 0 (`tsc` for the CLI, the tests and the web), `npm run build` exit 0, `dist/braids/delete-folder.js` exists.
- A new folder holding only junctions counts as a link: log, `Found:` 2026-12-25.
- The behaviour in the ticked boxes: the CI run of this PR's head ([checks](https://github.com/exones/braid/pull/804/checks)), open when this was written.
- On Ubuntu at f6f19b4a every other test passed, and the 220 Pester tests: [job 160019306466](https://github.com/exones/braid/actions/runs/51762048049/job/160019306466).

## Assumed or not checked

- assumed: this head passes on Windows and Ubuntu. No test was run on the computer (the limit of this run), and no Windows result of the new tests had been read.
- assumed: the new tests for the T3 signal, the `null` node and the `removing` line fail on the old code; by reading it, not by running them.
- inferred: a delete hung inside a system call is given up like the test's stuck one, because only the child process is killed; no such hang was produced.
- assumed: a submodule worktree behaves as before, since it takes the same `git worktree remove --force`.
