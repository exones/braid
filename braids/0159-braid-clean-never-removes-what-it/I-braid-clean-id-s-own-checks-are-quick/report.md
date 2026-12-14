# 0159/I: braid clean <id>'s own checks are quick

## What changed

`worktreeUnsafe` (`src/braids/remove-worktree.ts`) no longer does two things an earlier check of the same worktree had just done:

- The worktree's own `git status` uses `--ignore-submodules=dirty` instead of `none`. With `none` it walked every submodule again (one child `git status` each). It is reached only after every initialised submodule, nested ones too, was found clean by its own `git status`. The recorded submodule commit is still compared, so a moved pointer still shows.
- A moved submodule pointer no longer asks a second time whether the submodule's HEAD is on a remote (`onRemote`, removed): the submodule check had just walked HEAD, branches and tags and found nothing outside the remotes.

An everix `clean 0074` dry run goes from 262 `git` processes to 208. **The 10 to 15 s target is not met** (median 21.8 s), and the run is not shown to be faster.

## Where the check time goes

`clean 0074` checks 9 worktrees of the braid (7 review threads' checkouts, 2 workers'), in a pool of up to 12 workers, each worktree's commands one after another. Branches are judged from refs, at no comparable cost. Each worktree has 5 initialised submodules. Per worktree on the base (`run/trace-summary.txt`, from `GIT_TRACE2_EVENT`; summed seconds are over all 9, at load about 47):

| Command | Calls in the run | Summed | Per worktree |
| --- | --- | --- | --- |
| worktree `status --ignore-submodules=none` | 9 | 44.5 s | 1 |
| submodule `status` (the check) | 45 | 15.3 s | 1 per submodule |
| child `status` the worktree's status starts in each submodule | 45 | 12.6 s | 1 per submodule (removed) |
| submodule `rev-list` (HEAD, branches, tags) | 45 | 6.9 s | 1 per submodule |
| `ls-files --stage` (worktree and submodules) | 54 | 6.7 s | 6 |
| `worktree list` | 11 | 3.3 s | 1 |
| `rev-list HEAD --not --remotes` (moved pointer) | 9 | 2.4 s | 1 (removed) |
| `rev-parse`, `merge-base` | 36 | 4.3 s | 4 |

The worktree status time includes waiting for its 5 children. Alone, on a 26,000-file worktree, it took median 0.84 s with `none` and 0.24 s with `dirty`, same output (`run/checks-only.txt`).

Progress lines of one branch run (`run/progress-item-B.err`, 16.9 s): T3's lists and GitHub 0.2 to 8.4 s, 9 `thread show` 8.6 to 9.3 s ("reading done"), the checks' answers at 16.2 to 16.6 s, the second pass 0.3 s.

## Faster or not: can't decide

`braid clean 0074`, everix, dry runs only, 5 rounds in seeded random order, a fresh process each, 31 s before each run; A and A' = build of `1c5f2c5c` (the braid branch with 0159/H), B = `72b4ff3b`'s `src/` (`run/matrix.mjs`, `run/runs-item.jsonl`, `run/summary-item.txt`). Threshold 20 %, named in the log before the runs.

| Fact | Expected | A (live) | B (live) |
| --- | --- | --- | --- |
| commit and build | A = base, B = branch, `npm run build` | `1c5f2c5c` | the `src/` of `72b4ff3b`, built before its commit |
| data set | everix, read-only, 9 worktrees of 0074 | `1373f6aea1`, 112 worktrees | same |
| reset | warm ancestry and disk caches, GitHub and T3 caches expired | 31 s wait, fresh process | same |
| load before a run | quiet | **1 to 73 %**, other work on the machine | **30 to 82 %** |
| free disk | enough | 335 GB | same |
| T3 | signed in, answers | yes, no timeout | same |
| runtime | Node 26.13.0, default memory and GC | 26.13.0, git 2.55.0 | same |

The load row is not as expected: there is no quiet number.

| Variant | Runs | Median | Range | Checks after the read, median | Longest stretch without a line |
| --- | --- | --- | --- | --- | --- |
| A | 5 | 24.9 s | 23.6 to 37.1 | 14.8 s | 4.93 s |
| A' (A again) | 5 | 27.1 s | 20.1 to 28.1 | 13.0 s | 5.00 s |
| B | 5 | 21.8 s | 16.9 to 32.8 | 9.7 s | 4.99 s |

`Verdict: can't decide (median ratio B/A 0.87, B/A' 0.81; ranges overlap; A/A spread 8.6 %; threshold 20 %). Measured: wall time, progress stamps, output hashes.`

The checks alone through the pool, alternated (`run/checks-only.txt`), also can't decide: with 12 workers A 11.7 s and B 14.0 s median (ranges 7.6 to 15.9 and 9.3 to 17.4); one after another, as `--yes` does them, A 30.7 s and B 26.0 s (27.4 to 36.6 and 21.9 to 31.8). What is certain is the 54 fewer processes.

## Why simple changes don't reach 10 to 15 s

- The read before the checks takes about 11 s (T3's lists, GitHub, `thread show`), which this strand doesn't change (0088/B), and the checks start only after it.
- What is left in a check is needed: per submodule its index (for nested ones), its status and one history walk; for the worktree its status. None answers another. Smaller repeats remain (`worktree list` and the checkout's own `rev-parse`, once per worktree, about 4 s summed over 9 parallel checks); they are the guard run right before a removal and were left.

Leftover **2026-12-14-275x**: start the item's checks beside the read (not tried; inferred total about the longer of the two, 12 s here). `--yes`, which does the actual cleanup, still checks one worktree after another.

## Safety: same decisions

- All 15 everix outputs (A, A', B) have one hash (`86ee6afdbd`): 11 lines for 0074 and `worktrees: 9 would be removed, 0 kept`. (`sameOutputAsFirstA: false` on the first line of `runs-item.jsonl` only means no A had run yet.) These hold no kept folder; the kept cases are shown by the fixtures.
- The superproject status check keeps on its bad cases: dirty worktree, dirty and untracked files in a submodule and a nested one (`test/clean-submodules.test.ts`, one case added). The pointer filter: a submodule commit, branch or nested branch on no remote, and a stash, still keep (same file); a submodule tag, unpushed work and a folder held by another thread in `test/clean-guards.test.ts` and the other `clean-*` files.
- With the submodule's own status disabled in the built code, the submodule cases fail, so the worktree status alone no longer covers them and the tests see it.
- Item versus whole run: the fixture test in `test/clean-item.test.ts` passes.

## Docs

Updated: `docs/decisions.md` D0085.1 (the flag). Unchanged: `README.md`, `docs/getting-started.md`, `docs/cli.md`, `docs/board.md`, `docs/autonomy.md`, the CLI's help text, `docs/development.md`, `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md` (none names these git commands).

## Open

- The speed box stays open (not near 10 to 15 s).
- Test pick: `-List` suggested 29 files. I ran 18: dropped `metrics-page`, `metrics-speed`, `stats`, `stats-compare`, `trace`, `trace-calibrate`, `trace-messages`, `trace-metrics`, `trace-sources`, `launch`, `start`, `unreadable-other-items` (they reach `clean.ts` only through fixtures and never run clean); added `github-cache` (runs clean). CI runs the full suite.

For later items:
- Leftover 2026-12-14-275x (filed): the read and the checks one after the other; `--yes` sequential.

Needs the user: none

## Impact

- components: the never-lose-work check `worktreeUnsafe` (`src/braids/remove-worktree.ts`), used by every `braid clean` dry run (in the pool workers) and before every removal by `--yes`, for one item and the whole project. Its answers are the same; it starts fewer `git` processes.
- docs: `docs/decisions.md` D0085.1.

Search for other users: `rg "worktreeKept|removeWorktree|worktreeUnsafe" src` gives `commands/clean.ts`, `braids/worktree-checks.ts`, `braids/worktree-checks-worker.ts` and the file itself; `rg "onRemote" src test` found no other user.

## Verified

- Where the time goes: log, 2026-12-14; `run/trace-summary.txt` (`run/trace.mjs`), `run/progress-item-B.err`.
- Timings, gaps, output hashes: `run/runs-item.jsonl`, `run/summary-item.txt` (`run/matrix.mjs`, `run/timed.mjs`, `run/summary.mjs`, `run/phases.mjs`).
- Checks alone and one status: `run/checks-only.txt` (`run/pool.mjs`, `run/st.mjs`).
- everix untouched: `git status --porcelain` hash the same before and after, HEAD `1373f6aea1`; no `--yes`.
- Gate: `npm run verify -- -Tests <18 files>`: `tests 177`, `pass 177`, `fail 0`, `docs-gate: passed`, about 22 min.

## Assumed or not checked

- inferred: starting the checks beside the read would bring the run near 12 s; not built or timed.
- not checked: a quiet machine; Linux (CI runs the tests); `--yes` on everix.

(The scripts in `run/` were run from the checkout's ignored `temp/`, next to copies of the two builds.)
