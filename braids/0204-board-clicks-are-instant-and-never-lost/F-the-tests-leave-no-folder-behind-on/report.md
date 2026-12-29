# 0204/F: The tests leave no folder behind on Ubuntu

## What changed

- **The cause.** `test/support/done-fixtures.ts` removed its scratch folder in a root `after` hook. Node runs those hooks in the order they were added, and the helper's is added first, so the folder was removed before a test file's own hooks had stopped what it started. An outgoing list of `board-launch-clicks.test.ts` still at work then made its state folder again (`launch-root-*/.braid/.gitignore`), and the leak check found it.
- **The fix.** The helper now removes the folder when the process ends (`process.on("exit")`), after every hook of the file. It covers all files that use the helper. No product code changed.
- **The print.** The leak check in `scripts/Test-Node.ps1` now lists the first 20 files and empty folders inside each folder that was left.
- `test/board-moves-clicks.test.ts`: the top-level `await` below the first tests moved above them.
- `test/done-fixtures.test.ts` (new): a child test file writes into the scratch folder from its own `after`. The folder must be gone when the child ends.

## Why

CI turned the Ubuntu run red at random though every test passed.

## Validation

`verify (ubuntu-latest)` on the fixed code, commit 01448e866, run 52442471419:

| Attempt | Job | Result |
| --- | --- | --- |
| 1 | 162228650679 | red: a different leak, `braid-home-*/.local/state/gh/device-id` (see "Open") |
| 2 | 162242386342 | green |
| 3 | 162251978445 | green |

The run on the PR's final head, which differs from 01448e866 only in `docs/development.md` and `braids/`, is one more.

The brief asks for 5 green runs in a row. The coordinator set 2 as enough when the fault is shown on purpose, which the new test does.

`verify (windows-latest)` failed once on 01448e866 (job 162228650253): `board-release-last-word.test.ts`, "finding 2: the board's Go, killed after it is recorded and before its texts left". That file removes its own folder and this change doesn't reach it. It passed on the next two attempts.

`first run (macos-latest)` of the same push was cancelled because GitHub gave it no runner.

## Docs

- Updated: `docs/development.md` (what the leak check prints; why the helper removes its folder at exit).
- Unchanged: `README.md`, `docs/getting-started.md`, `docs/cli.md`, `docs/board.md`, `docs/autonomy.md`, the CLI's help text, `docs/decisions.md`, `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md`: the change is to tests and the test runner only.

## Open

- **The other Ubuntu leak is still there** and can turn `main`'s CI red. It is leftover 2026-12-23-gkvd, older than this braid and out of scope here. Its contents are known now: `braid-home-*/.local/state/gh/device-id`. It failed 1 of the 3 Ubuntu attempts above.

For later items:

- The `braid-home-*` leak (2026-12-23-gkvd): `gh` writes its device id into a test's scratch home after it was removed. Switching off `gh`'s telemetry in `test/support/git-pin.ts` may fix it (not checked).
- The flaky Windows test of `board-release-last-word.test.ts` named above.
- Test files outside this braid with a top-level `await` below their first test, which `--test-force-exit` can drop: `board-release-last-word`, `board-start`, `board-steer`, `board-wake`, `clean-item`, `cli`, `coordinate`, `done-accept-t3`, `evidence`, `github`, `head-branch-lookup`, `launch`, `lookup-bound`, `notify-rule`, `programme-switch`, `projects`, `queue-take-wake`, `record-trips-commands`, `requests`, `reviews`, `stored-statuses`, `trace-events`, `trace-messages` (all `.test.ts`).
- The red CI attempt on the print commit ended with orphan `sh` and `sleep` processes that the runner had to stop, probably waiting test hooks.

Needs the user: none.

## Impact

- components: `scripts/Test-Node.ps1`, which every test run and CI use, prints more on a leak; its exit code is unchanged. `test/support/done-fixtures.ts`, used by more than 80 test files, removes its folder at process exit (`rg -l done-fixtures test`: nothing in them reads the folder after their tests).
- docs: `docs/development.md`, the two sentences on the leak check and on test cleanup.

## Verified

- The hook order: a file with two root `after` hooks and an `exit` handler on Node.js 26.13.0 printed `first registered (helper)`, `second registered (test file)`, `exit`.
- The cause in CI: attempt 4 of the print commit c0cf50739, job 162228608371: `braid-done-test-kQ3mav` holding `launch-root-crx4Nh/.braid/.gitignore`. Attempts 1 to 3 were green.
- The new test fails before the fix (`the scratch folder stayed`) and passes after: `braid gate -- pwsh -NoProfile -File scripts/Test-Node.ps1 test/done-fixtures.test.ts`, 1 test, 0 then 1 passing, on Windows.
- `test/board-moves-clicks.test.ts` after the move, same command: 26 tests, 26 pass.
- The two new Pester tests fail with the old script and pass with the new: `scripts/Test-Pester.ps1 test/pester/Test-Node.Tests.ps1`, 26 passed and 5 failed before, 28 and 3 after. The 3 are pattern tests that fail on this computer with and without the change; CI's Pester run is green.
- No late `await` in the braid's test files: the script parses each file with `rolldown/parseAst` and lists top-level statements with an `await` after the first one that registers a test. Over the 25 test files of `git diff --name-only --diff-filter=AM origin/main` plus the changed and new ones: `0 late await(s) in 25 file(s)`; on the old `board-moves-clicks.test.ts`: `board-moves-clicks:165`, 1.
- The worker gate: `braid gate` (`npm run typecheck`: `tsc -p tsconfig.json --noEmit && tsc -p web/tsconfig.json --noEmit`), exit 0.
- `scripts/Test-DocsGate.ps1`: passed.
- CI on 01448e866: the table above; `verify node 24 (ubuntu-latest)` and both other Windows parts green.

## Assumed or not checked

- inferred: the two red runs of PR #853 and the third one had this cause. They printed no contents; the folder's name and the red print run fit.
- inferred: `gh` is what writes `device-id`, from the path.
- not checked: the two red runs of 0208 on Node.js 24. Tests registered after a late `await` could write after the helper's hook, which the new removal also covers.
