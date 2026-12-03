# 0087/C: Fewer git processes in the test fixtures

## What changed

- `test/support/git-setup.ts` (new): `configureRepo` writes a test repo's identity and `origin` into `.git/config`, the same lines `git config user.name`, `git config user.email` and `git remote add origin` write, with no git process; `retargetOrigin` points a copied repo's `origin` at its new place.
- `test/support/done-fixtures.ts` `world()` and `test/support/start-fixtures.ts` `repo()` build their repos once per shape (per preset and ci, or with or without strands) in the suite's scratch folder and copy them for each later call. Two pushes became one in each.
- Eleven test files that repeated the identity pattern use `configureRepo`: coordinate, decisions, facts, lifecycle, lock, request-words, requests, requests-record, reviews, wait (and the two fixtures).
- Brief: a `## Plan` section and the log.

## Why

`npm run verify` started about 600 git.exe every 10 s. A repo made the long way took about 15-20 processes; each of the 19 `world()` calls in board-wake did it.

## Git process counts on a fixed sample

Counter: a preload (`NODE_OPTIONS=--import=count-git.mjs`) wraps `spawn`, `spawnSync`, `execFile`, `execFileSync`, `exec` and `execSync` and logs each call whose command is `git`; the CLI processes the tests spawn inherit it. Check: one `spawnSync("git", ["status"])` logged one line; one `execFileSync("git", ["--version"])` one more. The script is kept in the log's scratch folder only (not in the repo).

| Readiness | Before | After |
| --- | --- | --- |
| Commit | 492f7a4c (the braid branch) | 88da8d6a (this PR's code commit) |
| Files | the ten below | the same ten |
| How | one `node --test` process per file, 3 at a time, counter preloaded, after `npm run build` | the same script |
| Machine | CPU 80-99% from other programs (UI demo, board service, editors) | CPU 80% at start, same programs |
| Runs | 1 (counts come from one run of all 94 files, 29 min) | 1 |

Spread is not measured: one run each. A count does not depend on CPU, but a test that retries or waits can start more or fewer processes under load.

How the sample was picked: the ten heaviest files of the "before" run over all 94 files (that run was already done when the coordinator asked for a subset picked from a static count; it is used only to name the ten and was not repeated for "after").

| File | Before | After |
| --- | --- | --- |
| board-wake | 1795 | 1322 |
| start-clean | 1755 | 1558 |
| board-wake-delivery | 1717 | 1426 |
| requests | 1703 | 1637 |
| requests-awaited | 1157 | 972 |
| reviews | 1092 | 1014 |
| requests-record | 1049 | 1007 |
| done-merge | 1028 | 777 |
| start | 1000 | 754 |
| requests-several | 979 | 844 |
| **Total** | **13275** | **11311 (-14.8%)** |

CI test job (Verify step, the whole suite), before: the braid branch's last run, PR #458 at 64d8913d: windows-latest 18 min 12 s (job 18 min 54 s), ubuntu-latest 2 min 38 s. After: this PR's run 47208813080 at bffcf8ad, same test counts (node 1020 tests, Pester 128 on windows and 126 on ubuntu):

| Verify step | Before (#458, 64d8913d) | After (#462, bffcf8ad) | Node tests only, before / after |
| --- | --- | --- | --- |
| windows-latest | 18 min 12 s | 18 min 13 s | 15 min 23 s / 15 min 14 s |
| ubuntu-latest | 2 min 38 s | 3 min 30 s | 1 min 35 s / 1 min 58 s |

CI did not get faster: windows is the same within noise (−9 s of node tests), ubuntu was 52 s slower (one run each, a shared runner; no spread measured). The fixture change cuts about 15% of the git starts on the ten heaviest files, but those are a small part of the suite's time, and 84% of the starts left are the product's own calls.

## Heavy spots left

- `git -c core.quotePath=false ...` from the product (`src/braids/gitio.ts`): 9486 of the 11311 after, 21784 of 30591 in the whole suite. Out of scope (product code); the next real cut is the CLI calling git less.
- Setup left in the sample: `init` (153), `commit` (127), `add` (126), `checkout` (176), `push` (199) and the tests' own `git(...)` assertions. Removing them means a template per file's own `world()` or rewriting each test around a new shape, which the brief says to stop at.
- Other test files with their own `world()` (board-steer, board-acting, pauses, pm-asks, pm-requests and others using `-c user...` on each call) were not changed: they already make one process per call and gain little.

## Quick gate timings (one appended comment, in a clone)

Not on a quiet machine: the machine ran at 40-99% CPU from other programs during every timing (a UI demo script, the board service, editors); I could not stop them, and the spread is unmeasured. The PM accepted this caveat (tall-river-x9h8, B); the controlled comparison is CI's job times above. The picker saw only the one changed file (the clone's braid base was set to the commit under test).

| Readiness | |
| --- | --- |
| Branch state | clone of 88da8d6a, one comment appended to the file; `node_modules` shared with this checkout |
| Idle CPU before | 55-90% |
| Gates running | none of mine; other programs as above |

| Change | State | Test files picked | Quick gate | Fixed steps | Tests (`node --test`) |
| --- | --- | --- | --- | --- | --- |
| `src/commands/launch.ts` | after (run 1) | 4 of 94 | 177 s | 27 s | 150 s |
| `src/commands/launch.ts` | after (run 2) | 4 of 94 | 111 s | 12 s | 98 s |
| `src/commands/launch.ts` | before (492f7a4c) | 4 of 94 | 108 s | 12 s | 97 s |
| `src/braids/store.ts` | after | 79 of 94 | 503 s | 23 s | 480 s |

0087/A's numbers (same files, load 80-85%): launch.ts 979 s (tests 875 s), 4 of 78 files; store.ts not timed, picked 77 of 93; its full run on a lighter day 677 s (698 s in all) for all 93 files.

Hub limit: a change to a hub such as `src/braids/store.ts` still picks 79 of 94 test files and takes about 8.4 minutes of tests on this machine under 40-99% external load (a minute or more on a quiet one is not measured); it does not get to "minutes" in the sense of one or two. A leaf such as `launch.ts` takes under two minutes. The fixture change did not move the 4-file case (108 s before, 111 s after).

## Validation

Targeted runs, as the PM decided (no full suite locally): the ten sample files (160 tests, all pass), coordinate, decisions, facts, lifecycle, lock, request-words, wait, done and git-pin (101 tests, all pass). CI runs the full suite on this PR. Changing `test/support/` makes the quick gate pick every test, so it was not run on this branch; the gate's steps ran in the clone for the two files above (typecheck, build, docs gate pass).

## Docs

Checked, none affected: README.md, docs/getting-started.md, docs/cli.md, docs/board.md, docs/autonomy.md, docs/development.md (describes the gates, not the fixtures), docs/decisions.md, docs/braids-format.md, docs/roadmap.md, docs/npm-distribution.md; no CLI help text changed.

## Impact

- Shared: `test/support/done-fixtures.ts` (`world()`) used by 29 test files with the start fixtures, and `test/support/start-fixtures.ts` (`repo()`). Each call now returns a copy of a repo built once, so repos from one file share commit ids and timestamps across calls, and a test must not rely on a repo being newly created beyond what it did before (none did: the sample and `done`, `start` pass). The `origin` URL of a copy points at its own `remote.git`.
- New: `test/support/git-setup.ts`, used by the files listed above.
- No product code, scripts or CI changed.

## Verified

- Counter counts one call as one: a script with one `spawnSync("git", ["status"])` logged one line (log 2026-12-03, Measured).
- Counts before and after on the ten files: the table above, from the log's Measured entries.
- Targeted tests: `node --test` on the ten sample files, 10 of 10 files exit 0, 160 tests, 0 fail; `node --test test/coordinate.test.ts test/decisions.test.ts test/facts.test.ts test/lifecycle.test.ts test/lock.test.ts test/request-words.test.ts test/wait.test.ts test/done.test.ts test/git-pin.test.ts`: `ℹ tests 101, pass 101, fail 0`.
- Quick gate (typecheck, build, docs, picked tests) exit 0 in the clone: launch.ts 48 tests pass; store.ts 908 tests pass.
- `npx tsc --noEmit -p .` exit 0.

## Assumed or not checked

- inferred: CI is not faster; one run each of a shared runner, so a small difference is not told apart from noise.
- assumed: the machine load (40-99% from other programs) explains the 177 s run; the repeat at 111 s matches the pre-change 108 s.
- not checked: full-suite local run (decided by the PM: CI is the proof).
- not checked: counts under a quiet machine; spread over repeated runs.

For later items: none.
Needs the user: none.
