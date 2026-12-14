# 0159/I: braid clean <id>'s own checks are quick

## What changed

No product code. `src/braids/remove-worktree.ts` is as in the base, so `braid clean` keeps and removes what it did before. **The 10 to 15 s target is not met**: simple changes don't get there, for the reasons below. The strand delivers the measurements and two tests in `test/clean-submodules.test.ts` for work written while a worktree is being checked.

Two repeats looked redundant, were cut in `72b4ff3b` and were reverted after review, because each can lose work:

- **The second "is the submodule's HEAD on a remote" walk** of a moved pointer (`onRemote`). The submodule check answered it earlier, not at the same moment: a commit made in the submodule after that check and before the worktree's own `git status` was then removed by `--yes` (review of `af208231`, reproduced on a fixture).
- **The worktree status's walk of the submodules** (`--ignore-submodules=none` cut to `dirty`). With the walk above restored it catches that commit. It still misses the case where the worktree also records the new commit in that window and the submodule gets a new file: with `dirty` nothing shows, with `none` the file does and the folder stays. It takes three writes within seconds, and the base only holds on because of the file, but it is a case where the cut removes what the base keeps.

## Where the check time goes

`clean 0074` checks 9 worktrees of the braid (7 review threads' checkouts, 2 workers'), in a pool of up to 12 workers, each worktree's commands one after another. Branches are judged from refs, at no comparable cost. Each worktree has 5 initialised submodules. Per worktree on the base (`run/trace-summary.txt`, from `GIT_TRACE2_EVENT`; summed seconds are over all 9, at load about 47):

| Command | Calls in the run | Summed | Per worktree |
| --- | --- | --- | --- |
| worktree `status --ignore-submodules=none` | 9 | 44.5 s | 1 |
| submodule `status` (the check) | 45 | 15.3 s | 1 per submodule |
| child `status` the worktree's status starts in each submodule | 45 | 12.6 s | 1 per submodule |
| submodule `rev-list` (HEAD, branches, tags) | 45 | 6.9 s | 1 per submodule |
| `ls-files --stage` (worktree and submodules) | 54 | 6.7 s | 6 |
| `worktree list` | 11 | 3.3 s | 1 |
| `rev-list HEAD --not --remotes` (moved pointer) | 9 | 2.4 s | 1 |
| `rev-parse`, `merge-base` | 36 | 4.3 s | 4 |

The worktree status time includes waiting for its 5 children. Alone, on a 26,000-file worktree, it took median 0.84 s with `none` and 0.24 s with `dirty`, same output (`run/checks-only.txt`); that difference is the walk the rejected cut saved.

Progress lines of one base run (`run/progress-item-A.err`, 24.6 s): "reading done" at 10.2 s, the checks' answers at 23.7 to 24.3 s, the second pass 0.3 s. The nine checks alone, one after another as `--yes` does them: median 30.7 s (27.4 to 36.6).

## Timings

`braid clean 0074`, everix, dry runs only, 5 rounds in seeded random order, a fresh process each, 31 s before each run; A and A' = build of `1c5f2c5c` (the base, and so today's code), B = the dropped change `72b4ff3b` (`run/matrix.mjs`, `run/runs-item.jsonl`, `run/summary-item.txt`). Threshold 20 %, named in the log before the runs.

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

The checks alone through the pool, alternated (`run/checks-only.txt`), also can't decide. So the dropped change was not shown to be faster; dropping it gives up no measured speed.

## Why simple changes don't reach 10 to 15 s

- The read before the checks takes about 11 s (T3's lists, GitHub, `thread show`), which this strand doesn't change (0088/B), and the checks start only after it.
- A check's commands run one after another, and the repeats in it are second looks that catch what was written meanwhile. The two large ones are the cuts above; `worktree list` and the checkout's own `rev-parse` (about 4 s summed over 9 parallel checks) are the guard run right before a removal and were left.

Leftover **2026-12-14-53p7**: start the item's checks beside the read (not tried; inferred total about the longer of the two, 14 s here). `--yes`, which does the actual cleanup, still checks one worktree after another.

## Safety: same decisions

- The code that decides is byte-identical to the base (`git diff 1c5f2c5c -- src` is empty).
- New test `a submodule commit made after its check keeps the worktree`: fails at `af208231`, passes now.
- New test `a submodule commit recorded by the worktree and a new file, both after its check, keep it`: fails at `af208231` and with only the remote walk restored, passes now.

## Docs

None affected (no behaviour changed). `docs/decisions.md` D0085.1 is as in the base again.

## Open

- The speed box stays open (not near 10 to 15 s).
- Test pick: the change is one test file, so the gate ran `test/clean-submodules.test.ts`; CI runs the full suite.

For later items:
- Leftover 2026-12-14-53p7 (filed; it replaces 2026-12-14-275x, dropped because its numbers came from the dropped change): the read and the checks one after the other; `--yes` sequential.

Needs the user: none

## Impact

no impact outside its own code

## Verified

- Where the time goes: log, 2026-12-14; `run/trace-summary.txt` (`run/trace.mjs`), `run/progress-item-A.err`.
- Timings, gaps, output hashes: `run/runs-item.jsonl`, `run/summary-item.txt` (`run/matrix.mjs`, `run/timed.mjs`, `run/summary.mjs`, `run/phases.mjs`). Longest stretch without a line in today's code: 5.00 s (A and A').
- Checks alone and one status: `run/checks-only.txt` (`run/pool.mjs`, `run/st.mjs`).
- The race tests against the three variants: log, 2026-12-14 (the `Fixed:` entry).
- everix untouched: `git status --porcelain` hash the same before and after, HEAD `1373f6aea1`; no `--yes`.
- Gate: `npm run verify -- -Tests test/clean-submodules.test.ts`: `tests 22`, `pass 22`, `fail 0`, `docs-gate: passed`.

## Assumed or not checked

- inferred: starting the checks beside the read would bring the run near 14 s; not built or timed.
- not checked: a quiet machine; Linux (CI runs the tests); `--yes` on everix.

(The scripts in `run/` were run from the checkout's ignored `temp/`, next to copies of the two builds.)
