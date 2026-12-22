# 0159/H: braid clean <id> is fast and safe for a finished item

## What changed

- `braid clean <number>` no longer asks T3, one `thread show` at a time, about every other braid's record that names no folder. It reads one list of every thread over the sign-in (`t3_thread_list`, any status, subagents included, about 3 s) and asks only about records whose thread that list shows working (the rule `thread show`'s answer is judged by) or doesn't list, or whose row doesn't say which tasks are pending. Without the sign-in, with `access: cli` or on a failed call it asks all of them, as before. The list runs beside T3's own `thread list`. This changes how clean asks T3 (0088's area); the target needed it.
- A submodule check costs 3 `git` processes instead of 5 when nothing is lost: one walk for HEAD, branches and tags, and no `git` call for the stash when the ref files show none. When the walk finds something, or fails, the old commands run and give the same reason.
- A run of one item checks its worktrees in up to 12 workers (the whole-project run keeps 6). Only 6 and 9 workers were timed (4 runs each, no A/A, load not recorded per run), so 62 s against 36 s is indicative, and 12 itself is unmeasured (a nine-worktree item uses 9).

## Why

In everix a base-build `clean 0074` asked T3 78 times: its 9 own records and 66 other braids' records with no folder (since 0159/F's review fix, which closed a real gap). Under load T3 did not answer within 60 s, so the run kept everything. The checks were the second cost.

## Result: faster or not: can't decide; "a few seconds" is not met

Seen: B's median is 59.1 s against 104.4 s (A) and 105.1 s (A'). The ranges overlap, so this is no verdict that B is faster.

### Readiness (filled from the runs; the same for A and B unless a row says so)

| Fact | Expected | A (live) | B (live) |
| --- | --- | --- | --- |
| commit and build | A = base, B = the branch | `b38c58a4`, `tsc -p tsconfig.build.json` | the `src/` committed as `dd1bbaa4`, built on `b38c58a4` before the commit; same build command |
| data set | everix, read-only, 9 worktrees of braid 0074 | `1373f6aea1`, 111 to 114 worktrees listed, 9 of 0074 | same |
| reset | warm ancestry, blob, tree caches; GitHub and T3 caches expired; fresh process | 31 s wait before each run | same |
| machine load before a run | quiet (under 20 %) | **38 to 79 %**: other agents' test runs and a game | **38 to 79 %**, same rounds |
| T3 | running, signed in, answers within 60 s | running, signed in; **timed out in round 5 (A and A')** | running, signed in; no timeout |
| free disk | enough | 310 to 341 GB | same |
| runtime | Node 26.13.0, default memory and GC | Node 26.13.0 | same |

The load row is not as expected: there is no quiet number.

`braid clean 0074` (9 worktrees), everix, dry runs only, 5 interleaved rounds, A = `b38c58a4` (with 0159/F), B = this branch (`run/matrix.mjs`, `run/runs-item.jsonl`):

| Variant | Runs | Median | Range | Longest stretch without a line | Load before a run |
| --- | --- | --- | --- | --- | --- |
| A | 5 | 104.4 s | 79.0 to 209.0 | 4.84 s | up to 79 % |
| A' (A again) | 5 | 105.1 s | 78.7 to 116.2 | 7.65 s | up to 79 % |
| B | 5 | 59.1 s | 40.9 to 102.6 | 4.93 s | up to 79 % |

`Verdict: can't decide (median ratio B/A 0.57, B/A' 0.56; the ranges overlap, B's slowest runs against A's fastest; 5 runs per variant; threshold 20%). Measured: wall time, longest gap, output hashes.` The 0.7% A/A spread is that of the two medians only: A alone ranges from 79 to 209 s, and round 5 of A and A' did less work (T3 timeout).

Where a 40.9 s run went (`run/progress-item-B.err`): T3's lists and GitHub's `gh pr list` about 12 s, 9 `thread show` calls about 3 s, the 9 checks about 23 s. What is left and whose it is:

- The T3 command-line calls (`thread list`, `thread show` for the own records, 1 to 4 s each under load): **0088/B**.
- The checks, about 23 s of 40.9 s: **a proposed leftover** (see "For later items"), until it has a braid.
- The whole-project run on everix now times out on T3 at this load and keeps everything (all 113 worktrees): **0088/B**, not this strand.

## Safety: same decisions

- Every everix output of A, A' and B with T3 answering is byte-identical (13 runs, one hash); the two that differ are A's T3 timeouts. Those outputs hold real decisions: 11 lines for braid 0074 and `worktrees: 9 would be removed, 0 kept` (the outputs themselves are not committed: they name a private project's branches).
- With the T3 limit raised, the whole-project dry run and `clean 0074` name braid 0074's items with the same 11 lines (`run/equal.mjs`).
- Each cheaper check keeps on its bad case: stash (loose and packed ref, nested), submodule branch and tag, dirty and untracked files, a thread of another braid's old record working in the checkout (`test/clean-item.test.ts`), an unusable sign-in (every record is asked).

## Docs

Updated: `docs/cli.md` (the `braid clean` row), `docs/decisions.md` (D0159.4). Unchanged: `README.md`, `docs/getting-started.md`, `docs/board.md`, `docs/autonomy.md`, the CLI's help text (no flag changed), `docs/development.md`, `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md`.

## Open

- The first Completion box stays open (above).
- Test pick: `npm run verify -- -List` suggested most of the suite (`coordinate.ts` is a hub). I ran 32 files: every test that reaches `readT3`, `remove-worktree`, `readItem`, the live list or the check pool, plus `t3*`, `coordinate`, `cli` and `launch`. Dropped: the rest; CI runs the full suite.
- A list of every thread grows with T3's history (19 pages for 1900 threads here).

For later items:
- Proposed leftover, "a finished item's never-lose-work checks take about 23 s in a big project": in everix each of `clean 0074`'s 9 worktrees runs about 23 `git` processes (5 submodules, 3 each, plus 8), 0.5 to 2 s each under load; 9 workers took about 36 s for the checks alone against 62 s with 6 (indicative). Ways not tried: skipping a check, or an asynchronous `worktreeKept` that checks a worktree's submodules side by side. Related: the checks part of 2026-12-13-6y2d (whole run).
- Time `clean <id>` again on a quiet machine.
- `braid clean` (whole run) asks T3 75 times in everix and times out under load (0088/B).

Needs the user: none

## Impact

- components: `braid clean <id>` (`src/commands/clean.ts`: thread list, pool size), the item read (`readItem`, `src/commands/coordinate.ts`), `readT3`'s `reviews` option may be a promise (`src/board/t3.ts`), `signedInThreads` (new, `src/t3/live.ts`), `listEvery` (new, `src/board/t3-mcp.ts`), the submodule check (`src/braids/remove-worktree.ts`, used by every `braid clean` run and `--yes` removal), `ITEM_POOL_SIZE` (`src/braids/worktree-checks.ts`).
- data: none written beyond the git-ignored `.braid/` caches a dry run already writes.
- upgrade: no state or format changed; a machine without the T3 sign-in behaves as before.
- docs: `docs/cli.md`, `docs/decisions.md` D0159.4.

Search for other users: `readT3(` callers pass an array or nothing (the option's type only widened, `tsc` passes); `worktreeKept`/`worktreeUnsafe` callers (`clean.ts`, the pool worker, `removeWorktree`) see the same answers; `readItem` is called only from `clean.ts`.

## Verified

- Where the time went: log, 2026-12-14 (the traced base run: 78 `thread show` calls).
- Timings, gaps and output hashes: `run/runs-item.jsonl`, `run/summary-item.txt`; `run/timed.mjs`, `run/matrix.mjs`, `run/summary.mjs`.
- 9 versus 6 workers: log, 2026-12-14 (`run/pool.mjs`).
- Item versus whole on everix: log, 2026-12-14 (`run/equal.mjs`).
- The packed-stash test fails when the packed-refs read is removed: run by hand (`dist` edited, `node --test test/clean-submodules.test.ts`, `kept: a stash whose ref is packed` failed).
- Progress: longest gap 4.93 s over B's 5 runs (`run/runs-item.jsonl`).
- Everix untouched: `git status --porcelain` identical before and after, HEAD `1373f6aea1`; no `--yes`.
- Gate: `npm run verify -- -Tests <32 files>`: `ℹ tests 355`, `ℹ pass 353`, `ℹ fail 2`, 40 min at this load: `board-async` "answers within a second" and `clean-item` "a slow read says…" (both depend on timing). Rerun of those two files: `ℹ tests 14`, `ℹ pass 14`, `ℹ fail 0`; `docs-gate: passed`.
- Review fix (a row without pending tasks is asked): `npm run verify -- -Tests test/clean-item.test.ts`: `ℹ tests 9`, `ℹ pass 9`, `ℹ fail 0`; `docs-gate: passed`. This change came after the measurements; a reviewer's check found all 1910 live rows carry the field, so it should not change them (inferred).

## Assumed or not checked

- assumed: the two gate failures are load; they passed alone at 80 % load, and `clean-item` passed in an earlier run of the same code.
- assumed: T3's list gives every thread (19 pages, `total` matched the rows); a thread created while the pages are read can't hold an old record.
- not checked: quiet-machine timing; Linux (CI runs the new tests); `--yes` on everix.

(The `.mjs` scripts in `run/` that import `dist-new` were run from the checkout's ignored `temp/`, next to a copy of the build.)
