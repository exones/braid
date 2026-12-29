---
id: '0204/F'
title: "The tests leave no folder behind on Ubuntu"
status: Planned
labels: ["kind:task", "tier:S"]
dependencies: []
order: 60
---

## Goal

CI's leak check stays green on this braid's code. Since 0204/D (Merge and Start show under way until they have happened) it turns the Ubuntu run red about every second time, though every test passes. Merged as it is, it would make `main`'s CI red at random for everybody.

Expected size: about 80 lines in 4 files.

## Start here

- The two red runs, both `verify (ubuntu-latest)` of PR #853, each with `leak check: the tests left 1 braid-* item(s)` and one folder `braid-done-test-*`: https://github.com/exones/braid/actions/runs/52427188893 (372d5731) and https://github.com/exones/braid/actions/runs/52428847366 (bf2d192d). The green ones on the same code: 8a174b05 and b427cf08.
- `test/support/done-fixtures.ts`: makes that folder, one per test file, and removes it in `after`. More than 80 test files use it.
- `scripts/Test-Node.ps1`: the leak check, and `--test-force-exit` on Node.js 26.
- The test files this braid added or changed (`git diff --stat origin/main -- test`), first those of 0204/D: `board-launch-clicks.test.ts`, `board-page-redraw.test.ts`, `board-tap.test.ts`, and their helpers in `test/support/`.

## Change

- `scripts/Test-Node.ps1`: the leak check also prints what is in a folder that was left (the first 20 paths, relative), so a red run names its cause. Shared: every test run and CI use it. The Pester suite for it is `test/pester/Test-Node.Tests.ps1`.
- The test or helper that leaves the folder: fixed at its cause. If product code is the cause (for example the outgoing list still writing after its stop), stop and report it before changing it.
- `test/board-moves-clicks.test.ts`, line 165: a top-level `await` below the first test. `--test-force-exit` can drop tests registered after one (the note at the top of `board-tap.test.ts`). Move it above the first test, and look for the same in the other test files this braid added or changed.

## Already decided

- Measured: all four Ubuntu runs ran the same 3712 tests, so no test was dropped. Between the green 8a174b05 and the red runs only `docs/`, `braids/` and `README.md` changed, so it is timing, not the docs.
- Measured: among the last 40 failed CI runs, the only other ones with this folder are two of 0208 (A slipped tap on the phone can be taken back) on 2026-12-26, f1818684 and cacff2f3, both on Node.js 24. They ended with 4cab1b31, which changed `test/board-tap.test.ts`. Whether it is the same cause isn't known.
- inferred: something still writes into the folder after `after` has removed it (the outgoing list's runner, a board or a child process), or the process ends before `after` ran. The folder's contents decide between them.
- Not a fix: a longer retry in the removal without knowing the cause, ignoring this folder in the leak check, or removing it in the runner.
- Leftover 2026-12-23-gkvd (a `braid-home-*` folder left on Ubuntu) asks for the same print of the contents. Its cause is another one and stays out.
- 0204/E (Docs: Board clicks are instant and never lost) is in review beside this strand and changes only docs.

## Out of scope

- The test files that aren't from this braid and have a top-level `await` below their first test: name them under "For later items".
- `docs/board.md` and the other docs 0204/E changes.

## Completion

- [x] The cause is known and fixed, and the tests leave no folder behind
  Proof: report.md names what wrote or stayed, shown by the printed contents of a red run or by a test that makes it happen on purpose; then the `verify (ubuntu-latest)` job is green in 5 runs in a row on the PR's code (with a red rate of one in two, 5 greens by chance are about 3%). One leak in them fails it.
- [x] The leak check prints what a left folder holds
  Proof: its Pester test in CI, red before the change.
- [x] No test file of this braid has a top-level `await` below its first test
  Proof: the search and its output in report.md.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the type check's output in report.md's Verified section; the tests are proved by CI on the PR's final head.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.

## Plan

1. `scripts/Test-Node.ps1`: the leak check lists what a left folder holds; a Pester test first.
2. Find the writer: list what is in the scratch folder after all of a file's `after` hooks. Suspect: root `after` hooks run in the order they were added, so `done-fixtures.ts` removes the folder before a test file's own hooks stop its outgoing lists and boards.
3. Fix at the cause and add a test that fails before the fix.
4. Move the late top-level `await` in `board-moves-clicks.test.ts`; search the braid's test files for others with the TypeScript parser.
