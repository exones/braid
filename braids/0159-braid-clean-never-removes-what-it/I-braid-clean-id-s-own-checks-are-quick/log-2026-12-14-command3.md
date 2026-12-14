## 2026-12-14 21:22Z

Found: One worktree check of everix `clean 0074` (base 1c5f2c5c) ran about 29 git processes (262 in the run, 96.6 s summed, load about 47): the worktree's `status --ignore-submodules=none` alone was 44.5 s summed over 9 calls plus 12.6 s in 45 child `status --porcelain=2` processes, walking the 5 submodules that `submoduleUnsafe` had just read one by one. Alone, on a 26k-file worktree, that status took median 0.84 s with `none` and 0.24 s with `dirty` (same output, 4 alternated runs on 3 worktrees, load 88).

## 2026-12-14 21:22Z

Decided: Cut only what an earlier check of the same worktree already answers: the status uses `--ignore-submodules=dirty` (reached only after every initialised submodule, nested too, was found clean; the recorded commit is still compared), and the `rev-list HEAD --not --remotes` of a moved submodule pointer goes (its walk of HEAD, branches and tags already passed). Not changed: `--yes` still checks one worktree after another, and the checks still start after the read.

## 2026-12-14 21:22Z

Plan: everix `clean 0074` dry runs only (HEAD 1373f6aea1, 112 worktrees, 9 of 0074, T3 signed in, caches warm, 31 s between runs), 5 rounds of A / A-again / B in seeded random order, a fresh process each; A = build of 1c5f2c5c, B = this branch, Node 26.13.0; load and free GB read before each run. Threshold 20%; faster needs non-overlapping ranges and a difference over the A/A spread. Other agents and programs use this machine, so no quiet number.

## 2026-12-14 22:09Z

Measured: everix `clean 0074`, 5 interleaved rounds: A median 24.9 s (23.6-37.1), A again 27.1 s (20.1-28.1), B 21.8 s (16.9-32.8), one output hash; ranges overlap, so can't decide, and 10-15 s is not met (read about 11 s, then checks about 10 s). 262 git processes became 208. Filed leftover 2026-12-14-275x.
