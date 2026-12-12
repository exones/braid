# 0152/I report: working-tree read and the rest of each read command's time

## What changed

- `src/braids/store.ts`: `fsTree` lists a folder with one `readdir` with entry types and reads a file with one `readFile` (a missing file or a folder is null as before), instead of `exists`+`stat`+`read` per file and a `stat` per entry. A link is still followed to see what it points at.
- `src/braids/repo.ts`: `HEAD`, a remote ref, the main checkout and `origin`'s URL come from the files Git keeps (`commitByFiles`, `gitDirsByFiles`, `originUrlByFiles`), and `git` is asked only when the layout is unusual (a missing or symbolic ref, a rewritten URL, an included config, a bare repository). Used by `headOf`, `verifiedCommit` (`braidAt` and the preset judge, which no longer verify `origin/main` twice), `mainCheckoutOf`, `originRepoName`, `freshness` (`FETCH_HEAD`), the fetch's "is there an origin" test and `board/done.ts`.
- `src/braids/branches.ts`: the branch listing also gives `%(tree)`, so the tree listings need no `rev-parse` of tree ids.
- Read-only runs (`list`, `view`, `status`, `requests`, `check`, `autonomy`, `decisions`, `facts`, `inbox`, `limits`; set once by the program's entry, `setReadRun` in `src/braids/gitio.ts`; tests and the board never set it): a ref read (`tips`, the branch listing) is kept until a `git` command that may write has run (`gitWrites`), the record's listing is read once per commit, and the record's and lifecycle's blobs go through one `cat-file` (`readBlobs` in `src/braids/gitbranch.ts`). `requests` read `braid-requests` twice; it reads it once.
- `test/process-budget.test.ts`: exact budgets lowered: view 10 to 8, autonomy 12 to 8, requests 19 to 11, status 21 to 12 (list 7, inbox 4, decisions 3, check 0, the rest unchanged). `test/git-by-files.test.ts` (new, 4 tests) pins each file reader against `git` (plain checkout, linked worktree, packed refs, detached HEAD, odd names, a rewritten URL), `test/git-cached-per-root.test.ts` now expects 0 processes for the usual layout.
- Fix round 1 (review of 9e917912): `readBlobs` answers from its own batch and empties the memo before inserting, so the cap never costs the call a text; `originUrlByFiles` answers only for exactly one plain `url` line (a `#`/`;` comment, several urls, `worktreeconfig` or an include go to Git); the file readers ask Git when `GIT_DIR` or `GIT_COMMON_DIR` is set. New tests: `test/read-run-memo.test.ts` (ref memo read once and fresh after a `gitSync` write, none outside a read run, the cap crossed), and cases for a comment, two urls and `GIT_DIR` in `test/git-by-files.test.ts`.
- Docs: `docs/development.md` (new bullet "Files before processes, and each ref read once").

## Before and after

Setup: A and A2 are the base build (33484632, 0152/E merged) twice (the A/A run), B is 6a6ae808 (the head's src, test and scripts differ from it only by the fix round below: the blob memo's cap, `originUrlByFiles` falling back to Git for a comment or several urls, and `GIT_DIR`/`GIT_COMMON_DIR`; none of them is on a measured path, so the timings were not repeated); each built with `tsc -p tsconfig.build.json` in its own worktree; 7 counted runs per variant after a warm-up round, interleaved in a seeded random order; threshold 10%, same-bound 5%. Raw runs, order and readiness: `run/*.json`. Medians; min to max in `run/*.log` and `run/*.txt`.

Large fixture (450 braids, seed 1, no GitHub remote, so every gh-reading command starts one failing `gh`; CPU 4 to 21% per round) ([run/fixture-1.log](run/fixture-1.log)):

| Command | A | A2 (A/A) | B | Verdict (B against A) | git before to after |
| --- | --- | --- | --- | --- | --- |
| `check` | 1.12 s | 1.14 s (2%) | 0.52 s | faster 0.47x | 0 to 0 |
| `decisions` | 1.41 s | 1.31 s (7%) | 0.72 s | faster 0.51x | 3 to 3 |
| `view` | 2.00 s | 2.12 s (6%) | 1.34 s | faster 0.67x | 10 to 8 |
| `autonomy` | 2.05 s | 2.08 s (1%) | 1.25 s | faster 0.61x | 12 to 8 |
| `list` | 1.75 s | 1.73 s (1%) | 1.10 s | faster 0.63x | 7 to 7 |
| `requests` | 3.60 s | 3.53 s (2%) | 2.11 s | faster 0.58x | 19 to 11 |
| `status` | 3.99 s | 4.78 s (20%) | 2.34 s | faster 0.59x | 21 to 12 |
| `inbox --no-fetch` | 0.42 s | 0.39 s (8%) | 0.41 s | can't decide | 4 to 4 |
| `limits`, `facts` | 0.12, 0.22 s | 0.12, 0.23 s | 0.11, 0.24 s | can't decide, same | 0, 0 |

This repository (a worktree of `exones/braid`, T3 reachable, GitHub cache warm: an untimed run of the same command just before each timed one; CPU 10 to 60% per round, median 29%, so a loud machine) ([run/repo-warm.txt](run/repo-warm.txt)):

| Command | A | A2 (A/A) | B | Verdict | git before to after |
| --- | --- | --- | --- | --- | --- |
| `check` | 2.21 s | 1.95 s (12%) | 1.36 s | faster 0.62x | 13 to 10 |
| `decisions` | 0.85 s | 0.85 s (0%) | 0.62 s | can't decide 0.73x (ranges touch) | 3 to 3 |
| `view` | 0.99 s | 0.93 s (6%) | 1.04 s | can't decide (one B run 3.3 s) | 5 to 4 |
| `autonomy` | 1.17 s | 1.16 s (1%) | 0.72 s | can't decide 0.62x | 8 to 5 |
| `list` | 1.35 s | 1.26 s (7%) | 1.30 s | can't decide | 7 to 7 |
| `requests` | 4.87 s | 3.89 s (20%) | 2.84 s | can't decide 0.58x | 23 to 15 |
| `status` | 7.13 s | 7.90 s (11%) | 8.10 s | can't decide | 24 to 14 |
| `inbox --no-fetch` | 0.66 s | 0.77 s (16%) | 0.58 s | can't decide | 4 to 4 |
| `limits` | 0.10 s | 0.11 s | 0.12 s | can't decide | 0 to 0 |

With `--fresh` (GitHub read in every run) on this repository ([run/repo-fresh.txt](run/repo-fresh.txt)): `view` 3.62 / 3.98 / 3.46 s, `list` 4.33 / 3.89 / 3.88 s, `requests` 8.63 / 8.37 / 6.81 s, `status` 10.43 / 10.99 / 9.36 s (A / A2 / B), all can't decide. They stay over 1 s by design: `gh pr list` alone is 2.3 to 3.3 s (0152/C, 0152/E).

## Every read command against 1 s (after medians)

| Command | Large fixture | This repository (warm) | Over 1 s: cause |
| --- | --- | --- | --- |
| `--version`, `help`, `limits` | 0.11 s | 0.12 s | under 1 s |
| `check` | 0.52 s | 1.36 s | here: 10 git starts of the `related` check (branch listing, merged-into-HEAD, tree listing, briefs, plan branches); the machine was loud (inferred from the counts and the per-start time of 0.1 to 0.3 s measured here with a spy; not subtracted) |
| `decisions` | 0.72 s | 0.62 s | under 1 s |
| `inbox --no-fetch` | 0.41 s | 0.58 s | under 1 s |
| `facts` | 0.24 s | not run here | under 1 s (the fixture's `gh` fails at once; a real PR read was not timed) |
| `autonomy` | 1.25 s | 0.72 s | fixture: 8 git starts about 0.9 s (profile, spawnSync) and the read of the 450 braids 0.35 s (profile, measured); here under 1 s |
| `view` | 1.34 s | 1.04 s | fixture: 7 git starts and one failing `gh` start 0.9 s (profile), working-tree read 0.33 s (measured); here the median is 1.04 s with a range from 0.56 s: not decided against 1 s |
| `list` | 1.10 s | 1.30 s | 6 git starts (braid-requests, braid-inbox: for-each-ref, ls-tree, cat-file, `log --diff-filter=A`) plus the working-tree read (measured counts; the split of time not measured per command here, inferred) |
| `requests` | 2.11 s | 2.84 s | 11 to 15 git starts, among them `ls-remote` and `fetch` against origin (network, inferred: not timed apart), plus the working-tree read; `--fresh`: `gh` |
| `status` | 2.34 s | 8.10 s | here: T3. Seven `t3.cmd thread show` calls take 0.7 to 1.3 s each, 3 to 4 at a time: about 4 of the 6 profiled seconds are idle waiting (measured with a spy on `execFile`, log "Found" of 2026-12-12); git is 0.8 s of its 9 synchronous starts. Fixture: 12 git starts plus the working tree, no T3 (inferred) |

So after this strand under 1 s, measured: `--version`, `help`, `limits`, `decisions`, `inbox --no-fetch`, `facts` (fixture), `check` (fixture), `autonomy` (here). Over 1 s: `view`, `list`, `requests` (both), `autonomy` (fixture), `check` (here), `status` (both). The remaining time of `view`, `autonomy`, `list`, `requests` is git starts that no single process can answer for (a `for-each-ref --merged` per target, a tree listing and a brief read, `fetch` and `ls-remote`) and the read of the 450 braids (`readFile` of ~1,300 briefs, 0.19 to 0.35 s, which an async read pool could cut by about two thirds, measured on its own: 190 ms sync against 50 ms parallel for 1,276 briefs, not built). `status` needs a cache or one batched T3 read; `requests` needs its fetch skipped or cached. These can't reach 1 s without 0152/G (the board service as a warm cache) or a change of the T3 and fetch reads, which are not in this strand. Nothing was moved silently: the box in the brief is open for those commands.

## Readiness (expected next to live)

| Fact | Expected | A and A2 (base) | B (new) |
| --- | --- | --- | --- |
| commit and build | one base commit, the same compiler | `33484632` in its own worktree, `tsc -p tsconfig.build.json` (no web build), node_modules linked | `6a6ae808` the same way (the later commits only change docs, the report and the log) |
| data | same repository state for all | fixture seed 1 scale 1 (450 braids), generated once for all variants; this repository's worktree of 6a6ae808's tree | the same |
| cache state | the same treatment for all | fixture: no GitHub remote, failing `gh` each run; repository: warm = untimed run of the same command before each timed one, fresh = `--fresh` | the same, A and B interleaved with the same priming |
| machine | quiet | fixture: CPU 39% at start, 4 to 21% per round; repository: warm 10 to 60% (median 29%), fresh 13 to 63% (median 37%); other agents running (2 codex, 7 claude at start); not quiet | same rounds (interleaved) |
| disk, power | enough; mains | 300 GB free at the start; power and thermal state not recorded (desktop) | same |
| runtime | the same | node v26.13.0, git 2.55.0.windows.3, gh 2.103.x, HOME isolated for the fixture run | same |

## Validation

- Output unchanged on both repositories, old against new (`run/output-check-fixture.txt`, `run/output-check-repo.txt`): 23 identical, 0 different, 0 can't decide each, edge commands included. The check failed on a known bad build in 0152/C (`run/compare-known-bad-build.txt` there); this strand used the same script.
- Docs: `docs/development.md` updated (new bullet); `README.md`, `docs/getting-started.md`, `docs/cli.md`, `docs/board.md`, `docs/autonomy.md`, the help text, `docs/braids-format.md`, `docs/decisions.md`, `docs/roadmap.md`, `docs/npm-distribution.md`: unchanged (output and behaviour are the same).
- Gate: the picker's suggestion was every test (`src/cli.ts` is shared); I ran an explicit set of 73 files instead (every test importing a changed module, plus `cli`, `process-budget`, `startup-modules`, `inbox`, `start`, `edit`, the clean tests, the board tests that read the branch and record readers) and dropped the rest to CI.

## Open

- The strand's first box is open for `view`, `list`, `requests`, `status` and, on this repository, `check`, with the causes above.
- A `--fresh` read and the 30 s cache are 0152/E's; unchanged here.

## Verified

- Process budgets exact: `node --test test/process-budget.test.ts` passes with view 8, autonomy 8, requests 11, status 12 (it failed with "started only N, lower its budget" before they were lowered: log "Measured" and `run/` gate).
- File readers equal to `git`: `test/git-by-files.test.ts` 4 pass; `test/git-cached-per-root.test.ts` and `test/requests-record.test.ts` pass (the record write still starts ten processes, because the memo is off outside a read-only run).
- Timings with A/A: `run/fixture-1.json` and `.log`, `run/repo-warm.json` and `.txt`, `run/repo-fresh.json` and `.txt`; the script `run/measure-warm.mjs`, CPU per round via `run/cpu-range.mjs`.
- Output identical: `run/output-check-fixture.txt`, `run/output-check-repo.txt`.
- Gate: `run/gate-summary.txt`: 73 test files, 726 tests, 726 pass, 0 fail, docs-gate passed, 15 min 42 s. The exit code of the run was not captured; the summary lines are the evidence.

## Assumed or not checked

- inferred: the time of each remaining git start is the start itself plus the work of the command (`for-each-ref --merged` 83 to 220 ms, `diff-tree` 126 to 270 ms, `cat-file` 94 to 350 ms measured with a spy in one status run here); the split per command on this repository was not repeated.
- inferred: the cause of `requests` over 1 s is the network (`ls-remote`, `fetch`); not timed apart.
- assumed: `originUrlByFiles` gives the same repository name as `git remote get-url origin` where a global `url.<base>.insteadOf` exists; it only changes the title's name and a rewrite in the repository's own config makes it fall back to Git.
- not checked: SHA-256 repositories (the file readers accept 40 or 64 hex digits; the tree prefetch still uses the SHA-1 empty tree as 0152/C did); reftable repositories (the file reader finds nothing and asks Git); Linux (CI runs the new tests there).
- the exit code of the gate run (see above); the `view` repository median is within noise of 1 s.

## Impact

- components: every read command and the board's synchronous paths use the changed readers (`fsTree`, `headOf`, `braidAt`, `mainCheckoutOf`, `originRepoName`); output is identical (the output check above).
- data: none written; `.braid/` unchanged.
- upgrade: none; no stored format changes.
- docs: `docs/development.md` gets a bullet.

For later items:
- `status` (about 4 s of 6 on this repository): the seven `t3 thread show` calls through `t3.cmd`: one batched `thread list`, or the same short cache as GitHub's; its own item (not 0152/F, which is about the writing commands). (0152/J)
- `requests`: skip `ls-remote` and `fetch` for a read, or cache them for 30 s like GitHub's answer (they are network). (0152/J)
- An async read pool for the working tree (`fs.promises.readFile` over the briefs, then the synchronous reader on the cache, as the board does) would save about 0.13 s of 0.19 to 0.35 s on a 450-braid project; not built (the box's time is mostly git starts). (0152/J)
- A combined `ls-tree` of `braids`, `autonomy` and `BRAID.md` for `autonomy` would save one more start; a combined `for-each-ref` of `braid-requests` and `braid-inbox` one for `list`. (0152/J)

Needs the user: none.
