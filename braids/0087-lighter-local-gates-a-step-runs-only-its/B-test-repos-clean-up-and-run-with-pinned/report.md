# Report: test repos clean up and run with pinned git settings

## What changed

- `test/support/git-pin.ts` (new): pins `core.fsmonitor=false`, `gc.auto=0`, `maintenance.auto=false`, `core.fscache=true`, `core.preloadindex=true` through `GIT_CONFIG_COUNT/KEY/VALUE` for the test process and every git it spawns, and removes the folders its `mkdtempSync` calls made under the temp dir when the process ends. The 59 test and support files that make temp dirs or run git import it first, so a file run directly (`node --test test/<file>.test.ts`) is pinned too.
- `scripts/Test-Node.ps1`: each run gets its own empty temp folder (TEMP/TMP/TMPDIR); a `braid-*` item left in it fails the run (the leak check, exit cleanup off there so leaks show) and the folder is removed.
- `test/title.test.ts` left its `braid-title-*` repos (1,515 of the old leftovers); it now removes them in `after`. The other tests already cleaned up.
- `test/git-pin.test.ts` (new): the pinned values show in a repo made in the process; every test file that makes temp dirs or runs git imports the pin.
- `docs/development.md`: a section on the leak check and the pin.

Why: tests left `braid-*` folders and, with global fsmonitor on, one `git fsmonitor--daemon` per temp repo.

## Verified

- Before and after, with a global gitconfig `core.fsmonitor=true` (Measured, log 2026-12-03): old `title.test.ts` + `branches.test.ts` run directly add +6 `braid-*` folders and +7 fsmonitor daemons; the same two files on this branch add +0 and +0.
- After a failing test (also Measured): a test that makes a repo, runs `git status` and throws, run directly, adds +0 folders and +0 daemons.
- The leak check fails on a deliberately leaking test (not committed): `npm run test -- test/zz-leak.test.ts` prints `leak check: the tests left 1 braid-* item(s) in their temp folder: braid-zzleak-…` and exits 1 with every test passing.
- The pin holds for a directly run file: `test/git-pin.test.ts` reads each pinned key with `git config --get` inside a repo it makes; 7/7 pass with `title.test.ts`.
- Quick gate (`npm run verify`): picked every test (a shared file changed), 1,020 tests, 1,019 pass, 0 fail (one not counted as pass), 14 min. The gate exited 1 only on the first version of the leak check, which flagged T3's own `t3code/compile-cache` in the temp folder (log, Found). The check now looks at `braid-*` only; after that change I re-ran only `git-pin` and `title` tests through the runner (7/7, exit 0) and the deliberate leak (exit 1), not the whole gate again.

## Assumed or not checked

- assumed: the leak check passes in CI's full suite; CI on this PR is the proof (Completion box 1 stays unticked until CI is green). The full suite leaves no `braid-*` item here (the 14-minute run showed none), on Windows only.
- not checked: Ubuntu (TMPDIR, `GIT_CONFIG_COUNT` on its git) before CI.
- not checked: the 96-daemon count on the machine is unchanged by design (the old ones are not cleaned).

## Docs

Checked `docs/development.md` (updated), `docs/decisions.md`, `README.md`, `docs/cli.md`, `docs/getting-started.md`: no other doc mentions test temp dirs or git settings.

## Impact

- `scripts/Test-Node.ps1` (used by `npm test`, the quick gate and `verify:full`/CI): runs with its own TEMP; `braid-*` leftovers now fail the run. A future test that leaves a `braid-*` folder fails CI.
- Test files: each imports `test/support/git-pin.ts`; `GIT_CONFIG_COUNT` is set in their environment, which spawned processes inherit (tests that set their own `GIT_CONFIG_GLOBAL` keep it; the pinned values win since env config beats files). Because `test/support/` changed, the quick gate runs every test on this branch and on any later one touching it.

For later items: none.
Needs the user: none
