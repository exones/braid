# 0152/E report: GitHub reads with a short cache and `--fresh`

## What changed

- `src/board/ghcache.ts` (new): `.braid/github-cache.json` in the main checkout (found from the worktree's `.git` files, no `git` process) keeps the output of each `gh pr list` by its arguments with its time. A reader opts in with a maximum age; `list`, `view`, `requests` and `status` pass 30 s, `--fresh` passes 0 (reads GitHub and stores). A failed read is never stored; a missing, corrupt or foreign file is read as empty and replaced.
- `src/board/github.ts`: `readGithub` and `readPrStates` take the age. The full read lists the open PRs with their checks (0.7 s) and every PR without the check rollup (2.4 s) and joins them, not every PR with the rollup (8 s); a PR that opened between the two calls makes it fall back to one full call.
- `src/cli.ts`: `--fresh` on `list`, `view`, `requests` and `status` (help text and `docs/cli.md`); any other command still refuses it.
- No GraphQL query and no parallel start: the trace shows exactly one `gh pr list` per command, so there was nothing to merge (log, 2026-12-12).
- Review round: a stored entry that isn't JSON is read again, not served; a failed rename removes its temp file; when the cached `all` knows an open PR the cached `open` doesn't (or one opened between the two calls), `open` is read again (0.7 s) and stored, and only if that still misses a PR is one full read (8 s) made, so the next command in the window finds the two entries agreeing.
- Tests: `test/github-cache.test.ts` (10), `test/github.test.ts` (the first read now makes two calls).
- Docs: `docs/cli.md`, `docs/decisions.md` (D0152.1), `docs/development.md`.

## Before and after (this repository, median, min–max)

A and A2 are the base build (`10a45ba3`) twice (the A/A run); interleaved in a seeded random order, 7 runs (status 5). CPU 5–76% per round from other agents (`run/bench-e*.json`): not a quiet machine, so ratios matter more than seconds. Threshold 10%, same-bound 5%.

| Command | A | A2 (A/A) | B `--fresh` | B warm cache | gh: A / fresh / warm |
| --- | --- | --- | --- | --- | --- |
| `view 0150` | 4.16 s (3.58–4.43) | 3.93 s (5%) | 3.59 s (3.50–4.61), can't decide (0.86) | 1.19 s (0.87–2.26), faster (0.29) | 1 / 1 / 0 |
| `list` | 4.20 s (3.64–6.30) | 4.13 s (2%) | 4.15 s, same (0.99) | 1.56 s (1.02–2.49), faster (0.37) | 1 / 1 / 0 |
| `requests` | 12.63 s (10.29–13.85) | 13.13 s (4%) | 7.34 s (6.01–8.37), faster (0.58) | 3.58 s (2.20–4.55), faster (0.28) | 1 / 2 / 0 |
| `status 0150` | 16.24 s (14.76–23.38) | 17.07 s (5%) | 10.50 s (8.58–11.73), faster (0.65) | 7.15 s (5.59–20.89), can't decide (ranges touch) | 1 / 2 / 0 |

`--fresh` of `view` and `list` is the same single call as before (the small field list), so the same: the claim "measurably faster with `--fresh`" holds for `requests` and `status` (the full field list), not for `view` and `list`.

The brief's "under 1 s" box was replaced by the coordinator (2026-12-12) with a line: with a warm cache no `gh` call is left, and the rest (git starts, the working-tree read) is 0152/I's. Against 1 s anyway (after medians, warm): `view` 1.19 s, `list` 1.56 s, `requests` 3.58 s, `status` 7.15 s. The target is **unmet**, for causes outside this strand: with no `gh` process left, `view` starts 5 `git` processes, `list` 7, `requests` 23, `status` 24 (measured, trace), each 95–153 ms alone (measured in 0152/D), and the working-tree read of the braids (0152/I). `status` also reads T3. That the rest is git and the tree read is inferred from the counts and those timings, not subtracted. The one 20.9 s `status` warm run is an outlier on a loaded machine (unknown cause).

## Readiness (expected next to live)

Recorded during the run: the commit of the base build, the CPU per round and the order (`run/bench-e*.json`), the process counts per variant. The rest was read afterwards, in the same session on the same machine, or is marked not recorded.

| Fact | Expected | A and A2 (base build) | B (new build) |
| --- | --- | --- | --- |
| commit and build | one base commit, the same build twice, built with the same compiler | `10a45ba3` (0152/D accepted), built in a separate worktree with `tsc -p tsconfig.build.json` (no web build), `node_modules` linked from the new checkout | the checkout at `10a45ba3` plus uncommitted changes, `npm run build`; the same code is `ba811a7f` (the review round after it changes how a stale pair of entries is handled, not a measured path); the build id of the measured `dist/` itself: not recorded |
| data set | the same repository and GitHub state for all variants | this repository, `exones/braid`: the PR list hit the 500 limit (500 PRs read by `gh pr list --state all --limit 500`), 3 open PRs when read afterwards; PR count at each run: not recorded | the same repository, same session |
| cache state and reset | A, A2 never touch it; B `--fresh` reads and stores; B warm primed by an untimed run just before its timed one | no cache file used (the base build has no cache); a fresh `gh` call every run | `--fresh`: read GitHub, stored. warm: one untimed plain run before each timed run, so the entry was seconds old (under 30 s, not recorded per run); the cache file was removed after the benchmark |
| machine, load | quiet, no other agents | CPU 5–76% per round (`cpuPercent`, 21 rounds) from other agents; running processes per round: not recorded | the same rounds (interleaved) |
| free disk, power | enough disk; mains, no throttling | free disk at the run: not recorded (330 GB free on `C:` afterwards); power and thermal state: not recorded (a desktop session) | same |
| runtime | the same for all | node v26.13.0, git 2.55.0.windows.3, gh 2.103.3, read afterwards in the same session (not recorded per run) | same |
| gh login, network | the same | the user's own `gh` login, real GitHub; latency not recorded | same |

## Call sites that never read the cache

The cache is opt-in: only a call that passes an age reads or writes it. Passed by: `listBraids`, `listOpen`, `viewItem`, `linkedFrom` (`src/commands/braids.ts`, real `gh` only), `requests` list and one request's history (`src/commands/requests.ts`), `status` (`src/commands/coordinate.ts`). Not passing one: `braid accept` and every merge (`gh pr view` in `commands/done.ts`), `launch` (`view`, `fastLaneCheck` through `live`), `clean`, `next`, `start`, `handover` (`readGithub(..., 0)`), answering a wait (`conditions` without an age), `pauses`, `facts`/`recap`, `wait`, `pr wait`, `times`, `stats`, the board service (`readGithubAsync`). Tests with a fake `gh` pass none either.

## Verified

- `view`, `list`, `requests` warm and `--fresh`, three columns, A/A first, gh counts: `run/bench-e-1.txt`, `run/bench-e-2.txt`, raw runs, order and CPU per round in `run/bench-e.json`, `run/bench-e-status.json`; script `run/measure-e.mjs`; log `Measured:` 2026-12-12.
- No decision reads the cache. What the tests prove: (1) `test/github-cache.test.ts` "a cache that says the checks are green…": a reader that passes an age sees the stale green while `braid accept --merge` refuses on the live `gh pr view` (it never reads `gh pr list`, so this test shows the stale cache exists and accept is not fooled by it, not that accept would fail if it read the cache); (2) "the commands that write or decide never read or write the cache": `accept`, `next` and `status` with a test's `gh` leave no cache file, and a source check fails when any module other than `braids.ts`, `requests.ts` and `coordinate.ts` calls `readCacheMs()` (the only way to pass an age), which covers `launch`, `clean`, `start`, `handover` and answering a wait. Adding a reader of the cache to a deciding command breaks (2).
- Output unchanged: old build (`10a45ba3`) against new, same repository state, `run/output-check-warm.txt` and `run/output-check-fresh.txt` (new through `run/cli-fresh.mjs`): 20 identical, 3 different, 0 can't decide in both; the 3 are `help`, `--help` and no arguments, whose text gains `--fresh`. `view`, `list`, `requests`, `status`, `facts` and the edge cases are identical.
- `gh` off the PATH: old and new print the same stdout (hash) and exit 0 for `view`, `list`, `requests`, `status` (`run/gh-missing.txt`). A failing `gh` (a repository with no GitHub remote): `test/process-budget.test.ts` runs the real CLI on the fixture and counts are unchanged (view 10/1, requests 19/1, status 21/1, list 7/1 git/gh); `test/done.test.ts` "refusals … GitHub could not be read" and `test/github.test.ts` ("without gh the board keeps stored states", "gh that is not logged in") pass.
- Gate: `npm run verify -- -Tests <24 files>`, `run/gate.txt`: exit 0, 262 tests, 262 pass, 0 fail, 7.8 min. The picker said every test (`src/cli.ts` is shared); Review round: `run/gate-round2.txt`, github, github-cache, process-budget, board-cheaper-reads, done, coordinate and requests: exit 0, 106 tests, 106 pass, 0 fail, 4.9 min. The first round: I ran github, github-cache, process-budget, board-cheaper-reads, cli, braids, coordinate, done, done-merge, requests (and its answer, record, several, unblocks, wait-answer, awaited, read), open, readiness, unreadable-other-items, facts, board-async, clean-sweep and start: the readers of the changed modules and the commands that call them. CI runs the rest.
- Docs: updated `docs/cli.md`, `docs/decisions.md`, `docs/development.md`; the CLI help text. Unchanged: `README.md`, `docs/getting-started.md`, `docs/board.md` (the board still reads with one `gh pr list` per refresh), `docs/autonomy.md`, `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md`.

## Assumed or not checked

- Timings are not a quiet-machine result (CPU 5–76%); `status` has 5 runs per variant, the others 7.
- not checked: Linux (CI runs it); the cache path through the worktree's `.git` file was run on Windows only; a repository with a separate `GIT_DIR` falls back to `git rev-parse` (not run).
- assumed: the `--fresh` timings of `requests` and `status` would stay 35–42% under the base on a quiet machine; the ratio is measured here under load.
- inferred: the remaining seconds of the warm commands are `git` starts and the working-tree read (see above).
- not checked: two commands writing the cache file at once. Each writes a temp file and renames it; the worst case is one lost entry, which costs one fresh read.

## Impact

- components: `braid list`, `view`, `requests`, `status` (cache and `--fresh`); `readGithub` is also what `next`, `clean`, `start`, `handover`, `pauses` and `recap` call, which now make two `gh` calls (open with checks, all without) instead of one, with no output change (the output check, the `status` process counts). The board's own read (`readGithubAsync`) is unchanged.
- data: a new local file `.braid/github-cache.json` (never committed, losing it costs one read).
- docs: `docs/cli.md`, `docs/decisions.md`, `docs/development.md`.
- upgrade: none; older `.braid/` state is unaffected.

For later items:
- Process budget: a working fake `gh` on the PATH would pin the two-call count (open, then all) and the warm 0; the budget fixture's real `gh` fails on its first call, so it counts 1. Not done here (an executable `gh` shim differs on Windows and Linux).
- 0152/G: the board service already holds a warm read; a command could ask it instead of reading the file.
- 0152/I: after this strand the warm commands are bounded by the git starts and the working-tree read (list above).

Needs the user: none.
