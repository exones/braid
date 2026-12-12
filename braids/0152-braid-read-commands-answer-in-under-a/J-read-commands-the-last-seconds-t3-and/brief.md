---
id: '0152/J'
title: "Read commands: the last seconds, T3 and network reads and one-process listings"
status: To Do
labels: ["kind:task", "tier:M", "experiment"]
dependencies: ['0152/I']
order: 57
---

## Goal

After 0152/I, these read commands were still over 1 s (0152/I's report.md, PR #550): on the large fixture `view` 1.34 s, `autonomy` 1.25 s, `list` 1.10 s, `requests` 2.11 s, `status` 2.34 s; on this repository `status` 8.1 s and `check` 1.36 s. This strand takes the causes 0152/I named and brings each read command of the braid's goal under 1 s on both repositories, or measures exactly why one can't.

Expected size: about 300 lines in 8 files.

## Start here

- 0152/I's report.md (its per-command 1 s table, the profiles and its "For later items"), and 0152/A to E's reports for the benchmark, budgets and the GitHub cache.
- `status`: the T3 thread reads through `t3.cmd thread show` (7 calls at 0.7–1.3 s each on this repository, measured by 0152/I with a spy on `execFile`).
- `requests`: its `ls-remote` and `fetch` against origin.
- `autonomy`: the separate tree reads of `braids`, `autonomy` and `BRAID.md`; `list`: the separate `for-each-ref` of `braid-requests` and `braid-inbox`.
- The working-tree read: 0152/I measured an async read pool at 50 ms against 190 ms sync on the fixture, not built.

## Change

- `status`: read T3's threads in one call (a batched list) or through the same short cache as GitHub's answer (0152/E), with `--fresh` reading fresh.
- `requests`: no `ls-remote` or `fetch` on a plain read, or cached like GitHub's answer; say which and why.
- `autonomy` and `list`: one git process where 0152/I's report names two.
- The working-tree read: the async pool, if the profile still shows it worth more than about 0.1 s.
- First measure the causes 0152/I left inferred (`check` on this repository, the `requests` network split), so no change is made on a guess.
- Lower the budgets in 0152/A's process-budget test exactly.

## Already decided

- Output unchanged (the braid's rule); merges and acceptance read GitHub fresh (0152/E). T3 data may be as old as GitHub's cached data, about 30 s, on reads only.
- Added by the coordinator on 2026-12-12 from 0152/I's "For later items" (logged as Decided on the braid): these causes belong to the read commands of the goal, not to 0152/F's writing commands.

## Out of scope

- The writing commands and `clean` (0152/F); the board as a warm cache (0152/G).

## Plan

1. Measure the causes 0152/I left inferred, with a spy over child processes (`run/spy.mjs`): `check` here, the `requests` network split, the T3 calls. Written after the fact from the log (the first measurements came before this section was written).
2. `status`: a 30 s cache of `thread list` and `thread show` around the T3 runner; `--fresh` asks T3. `requests`: no `ls-remote` or `fetch` within 30 s of the last good fetch; `--fresh` fetches. `list`: one `for-each-ref` for both record branches. `braids/` read ahead in parallel. What a read-only run learns about objects (ancestry, tree listings, blobs, Done dates) is kept between runs.
3. Process budgets exact (list 7 to 6; the others do not change on a cold run); tests against the real tool for each reader and cache.
4. Measure: A/A first (base build twice), then B, interleaved in a seeded random order, the large fixture and this repository, warm and `--fresh`; output check old against new on both.

| Fact | Expected | Live |
| --- | --- | --- |
| build | A = A2 = 36431675 (0152/I accepted), B = the PR head, each `tsc -p tsconfig.build.json` (A in its own worktree, node_modules linked) | A 36431675 twice, B 6c01bf9d |
| data | fixture seed 1 scale 1 (450 braids), this repository's worktree | the same fixture; this worktree at B's tree |
| cache state | the same treatment per variant: warm = an untimed run of the same command before each timed one, `--fresh` separately; the base build reads and writes only the GitHub cache, B also the new files in `.braid/` (primed the same way) | as expected |
| machine | CPU under 25% | fixture round CPU 5 to 46% (start 17%); this repository 3 to 34% (median 16%), 5 to 46% fresh; other agents running (2 codex, 7 node, 6 claude), so not quiet |
| tools | node 26.13.0, git 2.55.0.windows.3, gh 2.103.x | the same |

## Completion

- [x] Every read command of the braid's goal answers in under 1 s on this repository and on the large fixture, or report.md names the measured cause of each that doesn't; closed on these numbers by the user's decision of 2026-12-12 (bumpy-blanket-8uie): `facts` and `status` are exempt from the goal, `requests` on the fixture (1.28 s) goes to 0152/G
  Proof: 0152/A's benchmark, before and after, on this Windows machine after an A/A run, with a readiness table per variant; a profile per command still over 1 s.
- [x] `status` on this repository no longer starts a `t3` process per thread
  Proof: a spy or trace count of `t3` process starts for `status 0152`, before and after.
- [x] Output unchanged
  Proof: 0152/A's output check on both repositories, no differences.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the gate's output in report.md's Verified section, with the test counts.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
