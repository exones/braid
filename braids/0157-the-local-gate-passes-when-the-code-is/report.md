# 0157: the local gate passes when the code is right, even on a busy machine

## What changed

| Handle | Cause | Fix |
|---|---|---|
| 01yh, kzbl (requests multi-process lock / stale-lock tests) | Already fixed on main before this item: a live holder refreshes its lock and a waiter's deadline restarts on every hand-off (0078/L); the queue test runs on an injected clock. | none; the five files passed 10 of 10 under load (below) |
| eobh (two timing tests) | The lock-queue test was already on an injected clock. The inbox test still asserted an age of `0m`, which becomes `1m` when the clock crosses a minute. | `test/inbox.test.ts` matches `\d+m` |
| fvfr (clean says a worktree is still in use) | The helper process held the folder for a fixed 20 s. | `test/start-clean.test.ts`: the helper holds it until stdin closes or the test kills it |
| der5, khxu (EPERM renaming reviews.json) | Product race: on Windows a rename over a file can fail for a moment (scanner, other process). | `renameRetry` in `src/braids/state.ts` (up to 10 tries on EPERM/EBUSY/EACCES), used by `src/braids/reviews.ts` and the board's lease writes in `src/board/acting.ts`; test in `test/lock.test.ts` |
| cfru (silent 50-minute stall) | No per-test limit. Also `--test-timeout` alone reports the hung test at its limit, but the file's process stays alive on an open handle, so the run never ended (measured). | `scripts/Test-Node.ps1`: `--test-timeout=900000` (`BRAID_TEST_TIMEOUT_MS` overrides) and `--test-force-exit`; the spec reporter prints the failed test by name at the limit |
| 300z, yv5n (NUL in done-fixtures.ts) | A literal NUL byte in a template-string key. | `test/support/done-fixtures.ts` writes `\0` |

Docs: `docs/development.md` describes the timeout, `--test-force-exit` and `renameRetry`.

## Verified

- Hang fails by name: a throwaway test that never settles (not committed), run through `npm run test` with `BRAID_TEST_TIMEOUT_MS=3000`, ended in 4.7 s with exit 1 and `✖ deliberately hanging test (3010ms) 'test timed out after 3000ms'`. With `--test-timeout` alone the process kept running until my outer 40 s kill.
- The limit works in the real gate: in the full verify run below a test hit the 15-minute cap and the gate failed naming it.
- Listed tests 10 of 10: `test/lock`, `reviews`, `inbox`, `start-clean`, `requests` as 10 parallel copies (5 at a time, two waves) while the whole suite ran at `--test-concurrency=12` in the background on a 24-core machine other agents also used: all ten exit 0, 85 of 85 tests each.
- Full `npm run verify` under the same 12-way background load: run 1 failed on the 900 s cap above (3653 s, 1555 of 1560 passed); run 2 passed (exit 0, 1410 s, 1560 of 1561 tests, 1 skipped); run 3, fresh after the timeout fix, passed (exit 0, 2165 s, 1560 of 1561, 1 skipped).
- done-fixtures.ts is text: `git grep -c -P "\x00" test/support/done-fixtures.ts` has no hit; the file diffs as text from this commit on.

## Assumed or not checked

- Cause of the 900 s stall in `test/clean-submodules.test.ts`: no hang. The file's whole story is one test with about ten subtests (a dozen `clean` runs over a fixture of several git repositories), so the runner's per-test limit counts all of them together; alone the file takes about 6 minutes on this loaded machine, and under the 12-way suite load it passed 15 minutes once (569 s in run 3). Ruled out: a prompt or lock wait (the file passes alone, 18 of 18, and the second full run passed). Fix: the story test has its own `{ timeout: 3_600_000 }`.
- My first cap, 5 minutes, failed all ten copies when ten copies ran at once (about 50 test files on 24 cores), so I raised it to 15 minutes. assumed: enough for a loaded developer machine.
- inferred: `--test-force-exit` hides nothing, since the suites pass and the temp-folder leak check still runs.

For later items:
- `test/clean-submodules.test.ts` is one test of about ten subtests; splitting it would make the limit per step again.
- About 15 other `renameSync` state writes (`src/board/signals.ts`, `src/braids/kept.ts`, `src/braids/longruns.ts` and others) have the same Windows race and still use plain `renameSync`; they could use `renameRetry`.

Needs the user: none

## Impact

- docs: `docs/development.md` (per-test timeout, force-exit, `renameRetry`).
- data: `.braid/reviews.json` and the board's lease files are written as before; only the rename retries.
