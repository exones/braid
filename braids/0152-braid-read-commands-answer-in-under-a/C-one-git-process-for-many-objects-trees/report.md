# 0152/C report: one git process for many objects

## What changed

- `src/inbox/branch.ts`: the inbox entries are read with one `git cat-file --batch` (`blobTexts`, new in `src/braids/gitbranch.ts`), not one `git cat-file blob` per entry. A blob the batch can't give is read again alone, so the error is the one it always was.
- `src/braids/branches.ts`: the `braids/` trees of all braid and strand branches come from one `git rev-parse` and one `git diff-tree --stdin` against the empty tree (`prefetchTreeListings`), not an `ls-tree` per branch. `braidAt` reads only the briefs under the braid it looks for, in one batch.
- `src/braids/autonomy.ts`: the preset files and `BRAID.md` of `origin/main` come from one `git ls-tree` and, on the first read, one `git cat-file --batch`, not a `git show` per file.
- `test/process-budget.test.ts`: exact budgets lowered: list 81 to 7, inbox 78 to 4, view 15 to 10, autonomy 17 to 12, requests 32 to 19, status 84 to 71 (its shared tree reads). `check` is 0 on the small fixture (no branches), so it has no budget to lower; on this repository it went 27 to 13.
- `test/inbox.test.ts`: a missing inbox blob fails with the message of one `git cat-file blob` (passes on the base build too, checked).
- Why: one git start costs 80 to 150 ms on Windows, and `list` and `inbox` started about 500 (1500 on the large fixture).

## Before and after

Process counts (git), base then new: this repository: list 520 to 7, inbox 517 to 4, check 27 to 13, view 6 to 6, autonomy 7 to 7, requests 37 to 23. Large fixture: list 1506 to 7, inbox 1503 to 4, check 0 to 0, view 15 to 10, autonomy 17 to 12, requests 32 to 19. The counts for list and inbox are equal on this repository and the 3x fixture.

Times, median (min–max), A and A' are the same base build (A/A), B the change; machine 20–50% busy by other agents (2 codex, about 10 claude processes), T3 on the PATH for this repository, none for the fixture; threshold 10%, bound 5%. Raw runs, readiness and order are in `run/*.json`.

| Repository, command | A | A' (A/A) | B | Verdict (B against A) |
| --- | --- | --- | --- | --- |
| this repo, `inbox --no-fetch` (3 runs) | 45.7 s (40.3–54.0) | 45.2 s (44.2–51.5) | 0.53 s (0.53–1.02) | faster, ratio 0.01, indicative (3 runs), A/A 0.99 |
| this repo, `list` (3 runs) | 60.2 s (44.5–70.1) | 60.0 s (46.8–65.3) | 4.04 s (3.46–5.00) | faster, ratio 0.07, indicative, A/A 1.00 |
| fixture, `inbox --no-fetch` (3 runs) | 147 s (114–151) | 138 s (114–157) | 0.50 s (0.48–0.78) | faster, ratio 0.003, indicative, A/A 0.94 |
| fixture, `list` (3 runs) | 139 s (134–156) | 150 s (106–191) | 2.56 s (2.16–2.97) | faster, ratio 0.02, indicative, A/A 1.07 |
| this repo, `check` (7) | 3.89 s (2.77–6.27) | 3.77 s (3.30–6.17) | 2.46 s (1.93–3.30) | can't decide (ratio 0.63, ranges touch) |
| this repo, `view` (7) | 3.90 s | 3.87 s | 3.83 s | same (0.98) |
| this repo, `autonomy` (7) | 1.38 s | 1.24 s | 1.63 s | can't decide |
| this repo, `requests` (7) | 14.8 s | 15.2 s | 13.4 s | can't decide (0.90) |
| fixture, `check` (7) | 1.38 s | 1.51 s | 1.49 s | can't decide (no git processes either way) |
| fixture, `view` (7) | 3.11 s | 3.15 s | 2.76 s | can't decide (0.89) |
| fixture, `autonomy` (7) | 3.45 s | 2.66 s | 3.13 s | can't decide (A/A 0.77) |
| fixture, `requests` (7) | 5.19 s | 6.34 s | 3.91 s | can't decide (0.75, A/A 1.22) |

Not every command is under 1 s: **box 2 is not met**. `inbox` is (0.5 s on both). `list` is 4.0 s here and 2.6 s on the fixture. A profile of the new build shows why: here 4.3 of 4.9 s are spent waiting for child processes, mostly the one `gh pr list` (0152/E) and a git start of about 150 ms on this busy machine; on the fixture `list` and `check` spend about 1.2 s in `stat`/`existsSync`/`readdir`/`readFile` of the working tree's 450 braids, with no git process at all in `check`. The git batching can't remove those. The slow commands were measured with the build before the last edit to `braidAt` and the autonomy reader; their code paths don't use them (their process counts are the same, 7 and 4). The four quick commands were measured again on the final build.

## Validation

See Verified. Docs: `docs/development.md` (updated: new bullet "One process for many objects"); `README.md`, `docs/getting-started.md`, `docs/cli.md`, `docs/board.md`, `docs/autonomy.md`, the help text, `docs/braids-format.md`, `docs/decisions.md`, `docs/roadmap.md`, `docs/npm-distribution.md`: unchanged (output and behaviour are the same; `docs/board.md` describes the board's own async batching, which didn't change). Test picker: ran the suggestion as it came (`npm run verify`, 115 of 136 files, because `branches.ts` and `gitbranch.ts` are imported nearly everywhere), added none, dropped none.

## Open

- Box 2 (under 1 s for all six commands) is not met; see above. What would: 0152/E for the `gh` call, and a cheaper working-tree read (see For later items).
- `requests` still reads `braid-requests` twice (two `for-each-ref`, `ls-tree`, `cat-file` groups); `status` still starts 71 processes (0152/D).
- No review bots have commented yet (nothing posted before this report).

## Verified

- Process budget on the small fixture, lowered: `node --test test/process-budget.test.ts`: 14 pass, 0 fail (it fails with "started only N, lower its budget" before the budgets were lowered).
- Counts independent of size: `run/process-counts-after.txt` (list 7 and inbox 4 on this repository and on the 3x fixture).
- Timings with A/A: `run/repo-slow.json`, `run/fixture-inbox.json`, `run/fixture-list.json`, `run/repo-quick.json`, `run/fixture-quick.json` (and `-first`, an earlier build before the last edit); tables in the matching `.table.txt`.
- Output unchanged, final build, old against new: `run/compare-fixture.txt` (22 identical, `list` can't decide: the old build's second read timed out), `run/compare-fixture-list.txt` (`list` identical, longer timeout), `run/compare-repo.txt` (9 identical, `inbox` can't decide: a leftover was added meanwhile), `run/compare-repo-inbox.txt` (`inbox` and `list` identical). The check includes the failing commands.
- The output check fails on a known bad case: `run/compare-known-bad-build.txt` (a build with a wrong tree regex: `view` DIFFERENT, exit 1). That bug really happened and is in the log (Fixed).
- Missing object: `test/inbox.test.ts` "an inbox entry whose object is missing ...": passes on the new build and, with the CLI path pointed at the base build, on the base build; message `error: git cat-file failed: fatal: git cat-file <blob>: bad file`, exit 1.
- Gate: `npm run verify`, `run/gate-final.txt`: exit 0, 1320 tests, 1320 pass, 0 fail, about 20 min. (A first run passed all 1320 too but exited 1 on the leak check, one `braid-projects-board-*` temp folder; `test/board-projects.test.ts` alone leaves none and the second full run was clean.)

## Assumed or not checked

- inferred: the 0.5 s of `inbox` and the 4 s of `list` are the whole story of those commands: the cpu profile showed spawnSync dominating, and `gh pr list` as the long one is inferred from the same command being fast without it on the fixture (no GitHub remote), not timed alone.
- assumed: git outside Windows behaves the same for `diff-tree --stdin` with tree ids (tested here with git 2.55 on Windows; the CI runs it on Ubuntu). An object format other than SHA-1 isn't handled: `prefetchTreeListings` uses the SHA-1 empty tree id and, if its output can't be read, falls back to one `ls-tree` per commit. inferred from the code, not tested with SHA-256.
- not checked: the board's synchronous paths beyond the tests (they share these readers; the board tests pass).
- timings of slow commands have 3 runs (indicative); the quick ones are mostly can't decide on a machine this busy.

## Impact

- components: the `braid` CLI's read commands (`list`, `inbox`, `check`, `view`, `requests`, `autonomy`, and everything that loads live braids, `status` among them) and the board's synchronous paths use the changed readers; output is identical.
- docs: `docs/development.md` gets a bullet about the batched reads.
- upgrade: none; no stored data or format changes.

For later items:
- 0152/F or a new strand: the working-tree read of 450 braids takes about 1.2 s in stat/exists/readdir/readFile on Windows (`check` on the fixture has no git at all); one directory walk with its results reused would help every command.
- `requests` reads `braid-requests` twice; one read would save 4 processes.

Needs the user: none.
