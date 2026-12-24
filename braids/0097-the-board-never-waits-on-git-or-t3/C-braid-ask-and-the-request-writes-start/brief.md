---
id: '0097/C'
title: "braid ask and the request writes start fewer git processes"
status: Planned
labels: ["kind:story", "tier:M", "experiment"]
dependencies: []
order: 30
---

## Goal

`braid ask` and the other commands that write a request on `braid-requests` (`answer`, `withdraw`, `handover`, `wait`, `eta`, and the board's actions that run them) start at most half the git processes they start today, so they end in seconds on a busy machine. Today `braid ask` starts 36 git processes and takes 31 s even with a local remote; the board's `answer` action takes 22 to 27 s.

Expected size: about 250 lines in 5 files.

## Start here

- The braid's [background.md](../background.md), "`braid ask`: git processes": the trace of the 36 processes in order, and how it was taken (`GIT_TRACE2_EVENT` into a folder, one file per process, in a scratch clone with a local bare remote).
- `src/braids/requests.ts` and `src/commands/requests.ts`: how a request is written (fetch, read the branch, `fast-import`, `update-ref`, push) and what reads after the push (the second read of about 6 s: five `for-each-ref`, two `--merged`, `remote -v`, `config --get-regexp remote.*.gh-resolved`, `diff-tree`, `cat-file --batch`, `ls-tree`).
- `src/braids/gitio.ts`: the shared argument list of braid's git runners.

## Change

- Find, per git process of `braid ask`, why it runs, and remove the ones the write doesn't need: repeated `for-each-ref` and `ls-tree`/`cat-file` reads of the same refs, the read after the push when nothing needs it, `worktree list` and `var -l` when not needed.
- braid's own fetch and push of its record branches don't start git's automatic maintenance (`maintenance run --auto`, `commit-graph write`: four processes and about 2 s per ask), if a `-c` setting in gitio's list does it without changing the user's repository config.
- The same for `answer`, `withdraw`, `handover`, `wait` and `eta` where they share the path.
- Shared: the request write in `src/braids/requests.ts` (every request command and the board's actions), gitio's argument list (every braid command).

## Already decided

- Related to 0088 (braid tidies up after itself in T3): 0088/A puts `-c core.fsmonitor=false` in gitio's shared argument list; a setting this strand adds sits next to it, and whichever merges into `main` second keeps both.
- The record branch's content and format don't change; existing records still load.
- No change to when a request is pushed or to its retries on a moved branch.

## Out of scope

- The board's action endpoints themselves (0097/E); git calls outside the request commands.

## Plan

1. Measure main per command (`run/measure.ps1`: fresh clone per case, local bare remote, `GIT_TRACE2_EVENT` file counts), then read each command's argv list.
2. Cut what the write doesn't need: maintenance (gitio's `-c` list), the braid lookup on the branches when the checkout has the item, the second fetch of `answer`/`withdraw`/`eta` for a full handle, reads after the write.
3. Pin with a `spyOnGit` test, run the chosen gate, measure main and the branch three times each.

## Completion

- [x] Against a local bare remote, `braid ask --kind fyi` starts 17 git processes, `ask --kind decision` 38, `answer`, `withdraw` and `eta` 19, `wait --until` 17 and `handover` 42 (43 once the branch has a report)
  Proof: per command, `GIT_TRACE2_EVENT` file counts on main and on this branch in the same scratch clone with a local bare remote, with a readiness table and the raw value of every run in `run/counts.csv` (main one run; the branch three, `ask --kind decision` and `handover` with a report one); the counts are exact, the times are reported, not judged.
- [x] A test pins the git process count of a request write, so it can't grow back unnoticed
  Proof: the test counts git spawns through the `spyOnGit` hook for one `ask` and one `answer`; it fails on main's count.
- [x] braid's fetch and push of record branches start no `maintenance run --auto`, or report.md says why it can't be done without changing the user's config
  Proof: the trace on this branch shows no `maintenance` or `commit-graph` process; the repository's own config is unchanged (`git config --list --show-origin` before and after).
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
