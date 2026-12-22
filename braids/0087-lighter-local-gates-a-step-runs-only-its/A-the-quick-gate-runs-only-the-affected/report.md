# 0087/A: The quick gate runs only the affected tests

## What changed

- `scripts/Select-Tests.ps1` picks the test files for the quick gate from the files the branch changed (committed since the merge-base with the braid branch or `origin/main`, plus staged, unstaged and untracked) and the import lines of tests, support files and `src` modules. It prints each picked file with its import chain, or why it runs everything.
- `scripts/Verify.ps1`: `npm run verify` runs the picked files only; a docs-only change skips typecheck, build and tests (the docs gate still runs); `-All` runs every test in the quick gate; `-Full` (`verify:full`, CI) is unchanged and runs every test.
- `scripts/Test-Node.ps1` (`npm run test`) takes an optional file list and keeps its concurrency cap (half the cores, none when `CI` is set). With no arguments it runs `test` as before.
- `test/pester/Select-Tests.Tests.ps1`: 18 cases on a temp repo.
- Docs: `docs/development.md` (the gates, and a section "Which tests the quick gate runs") and `docs/decisions.md` (D0087.1).

## Why

A strand's `npm run verify` ran the whole suite (about 20 minutes, 23.6 for 0082's last PR) before every PR. The user chose import lines over coverage data or a hand-kept test map; CI's full run catches what the pick misses (D104).

## How the pick works

- A test is picked when it changed or imports a changed file, directly or through the modules it imports. `dist/<p>.js` stands for `src/<p>.ts`. Import forms read: `import`/`export … from`, `import "x"`, `load("x")` (also `load<Type>("x")`, the type over several lines), `import("x")` and `new URL("x", …)` of a source module (but not of `dist/cli.js`, which is how tests spawn the CLI).
- Every test runs when `src/cli.ts`, `package.json`, `package-lock.json`, a `tsconfig*.json`, the root `BRAID.md` (`test/readiness.test.ts` parses it), `scripts/**`, `test/support/**` or `test/fixtures/**` changed, for any file it can't classify (`web/`, `.github/`, `test/pester/`), when nothing changed, when git can't list the changed files, or when the base can't be found.
- Only Markdown, `braids/` and `docs/` changed: no tests, no typecheck, no build.

## Numbers

All timings were measured on this machine while other braids ran gates (CPU 80–85% on 11-28), so they are for comparing within one run, not absolute. The quick gate was timed for one appended comment in one file.

| Change | Test files picked | Quick gate | Fixed steps | Tests |
| --- | --- | --- | --- | --- |
| `README.md` only | none | 95 s | 95 s (no typecheck or build) | none |
| `src/commands/launch.ts` | 4 of 78 | 979 s | 104 s | 875 s |
| `src/commands/requests.ts` | 37 of 78 | 2466 s (2 load failures) | 87 s | 2379 s |
| `verify:full` | all 78 | 4654 s | Pester 619 s, other steps about 300 s | 3726 s (3 load failures) |

"Fixed steps" are the docs gate, toolchain selection, the picker, typecheck and build (for `-Full` also Pester and the package proof): the quick gate's total minus `node --test`'s own duration.

On 12-03 the same machine ran all 93 test files in 677 s (`npm run verify` on this branch, 698 s in all), against 3726 s for the full gate under the earlier load. What a gate costs depends as much on what else runs as on the pick.

Picks per one-file change on this branch merged with main (93 test files):

| Changed file | Picked |
| --- | --- |
| `test/title.test.ts` | 1 |
| `src/commands/sweep.ts`, `src/commands/gate.ts` | 2 |
| `src/commands/launch.ts` | 4 |
| `src/commands/board.ts`, `src/board/tailnet.ts` | 28 |
| `src/commands/requests.ts` | 44 |
| `src/commands/done.ts` | 53 |
| `src/commands/start.ts` | 55 |
| `src/board/model.ts` | 65 |
| `src/braids/title.ts` | 72 |
| `src/braids/store.ts` | 77 |
| `web/src/App.tsx` | all (not classified) |

## Impact

- Shared: `scripts/Verify.ps1`, used by every quick gate run (`npm run verify`, `braid gate`) and by CI's `verify:full`.
  - Quick gate: it now runs only the picked tests, and no typecheck, build or test for a docs-only change. A branch that changes `scripts/`, `package.json`, `src/cli.ts` or the test support runs everything, as before. A new switch `-All` restores the full test run.
  - `-Full` and CI: the same steps in the same order; the picker is not called. The only new thing in the file for them is the `-All` parameter.
  - The CI checks and `npm run verify:full` themselves are unchanged (`.github/` is untouched).
- Shared: `scripts/Test-Node.ps1` (`npm run test`), used by `verify:full`, CI and anyone running `npm run test`. With no arguments it is unchanged. With test files or folders among the arguments, only those run; options such as `--test-name-pattern x` are handed to `node --test` and, with no test file among the arguments, every suite runs. The concurrency cap is unchanged.
- Users of `Select-Tests.ps1`: only `Verify.ps1`.

## Docs

Updated: `docs/development.md`, `docs/decisions.md` (D0087.1; the number follows the D00NN.x scheme because D121 was already taken on main).
Unchanged: `README.md`, `docs/getting-started.md`, `docs/cli.md`, `docs/board.md`, `docs/autonomy.md`, `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md`. 0087/D covers `BRAID.md` and the rest.

Decisions: `import type` and `export type` lines don't count as dependencies (they are gone at runtime and the gate still typechecks everything): before the merge with 0077, a change to `src/commands/board.ts` picked 37 of 74 files with them and 19 without; `sweep.ts` 51 against 2. An empty change set runs every test. Picked files are run through `scripts/Test-Node.ps1` directly, not through `npm run test --`, so a long list doesn't have to fit through npm's shell. The size is about 420 lines in 8 files, against about 250 in 4 expected: the Pester suite and the docs account for the rest.

## The scope point: a widely imported module still picks most tests

The braid's goal says a one-file strand's quick gate takes minutes. That holds for the leaf modules (`launch.ts`: 4 files, about 16 minutes under load and probably about 2 without it; sweep, gate: 2 files) but not for the hubs: `src/braids/store.ts` picks 77 of 93, `title.ts` 72, `board/model.ts` 65, `start.ts`/`done.ts` 55/53, and `requests.ts` took 41 minutes under load, 53% of the full gate. Of 93 test files, 9 import no src module (6 spawn `dist/cli.js`), so spawn-only tests are not the main reason; the import graph itself is dense, because most tests import `done-fixtures` or the commands, which import the stores.

## Verified

- The picker's cases: `pwsh -NoProfile -File scripts/Test-Pester.ps1 -Path test/pester/Select-Tests.Tests.ps1` at 6643bfcf: `Tests Passed: 18, Failed: 0` in 28 s (log 2026-12-03, Measured). The cases are one changed module (direct and transitive importers, nothing else), staged/unstaged/untracked, a changed test, a removed module, each shared part, docs-only, a strand branch against its braid branch, no braid branch, no origin/main.
- One-file change picks only its importers, with reasons printed: the quick gate for `src/commands/launch.ts` printed `select-tests: 4 of 78 test file(s) import the changed code` with each chain, and ran 47 tests (log 2026-11-28, Measured).
- Docs-only skips typecheck, build and tests: the README-only quick gate printed `select-tests: no tests, typecheck or build: only docs changed` and took 95 s (log 2026-11-28, Measured).
- `verify:full` runs every test as before: 853 tests, Pester 43 of 43 (log 2026-11-28, Measured).
- The 3 failures in that full run are load, not the change: `board-async.test.ts:97`, `board-projects.test.ts:362` and `inbox.test.ts:70` each ran 85–141 s in that run; run alone, the three files passed 31 of 31 in 163 s (log 2026-11-28, Found). This branch changes no `src` or test `.ts` file.
- Review round 1: `test/board-tailnet.test.ts` and `test/t3-signin.test.ts` are picked for a change to `src/board/tailnet.ts`, `src/t3/signin.ts` and `src/t3/oauth.ts` (a clone of this head, one appended comment each: `test/board-tailnet.test.ts (imports src/board/tailnet.ts)`, `test/t3-signin.test.ts (imports src/t3/signin.ts)`); a change to `BRAID.md` printed `select-tests: every test: a shared or unclassified file changed`. The picker's Pester suite now has 21 cases (the typed `load<…>` over several lines, `BRAID.md` as shared, a corrupt git index falling back to every test): `Tests Passed: 21, Failed: 0`, 18 s.
- `scripts/Test-Node.ps1 --test-name-pattern=zzzznomatch test/title.test.ts` ran one file and filtered it (`ℹ tests 1`), so options pass through.
- The gate: `npm run verify` after review round 1, exit 0, 517 s: `select-tests: every test: a shared or unclassified file changed`, then `ℹ tests 1017, pass 1016, fail 0, skipped 1`, tests 506 s (the first run, at 6643bfcf, was 698 s with the same counts; log 2026-12-03, Measured).
- `braid check`: `braids OK: 98 braids, 226 strands`.

## Assumed or not checked

- assumed: the Pester cases fail on a wrong pick (an extra or a missed test). Their expected lists are exact (`Should -Be` on the whole list), but no deliberately broken picker was run against them.
- assumed: `verify:full` and CI behave as on main. The local `verify:full` ran once before the merge with main of 12-02 (0078's lean quick gate, Pester suites under `-Full`); since then only `npm run verify` and the picker's Pester suite ran here. By the user's direction, CI's full suite is the check. The conflict in `Verify.ps1` was resolved by taking 0078's version and re-adding the picker lines.
- inferred: the quick gate would take about 2 minutes for a leaf change on an idle machine (launch.ts: 4 files); measured only under load (979 s), and all 93 files took 677 s on 12-03.
- not checked: the Linux CI run of the Pester suite and the picker (paths are forward slashes from git, no Windows-only calls); CI will show it.
- not checked: tests that reach a module only by spawning `dist/cli.js` are not picked for it; by decision (D104) CI's full run covers them.

## For later items

- A cheap extra signal for the spawn-only tests: a test named after a module is picked for it (`start.test.ts` for `src/commands/start.ts`, `inbox-sweep.test.ts` for `src/commands/sweep.ts`, `gate.test.ts` for `src/commands/gate.ts`). Not built; the user did not ask for it.
- To make the quick gate quick for the hubs: pick tests by the direct importers only for a hub change (running the rest in CI), or split the shared `done-fixtures` and `start-fixtures`, which pull most of `src` into 40-odd tests. Both are choices for the user.
- 0087/D: `BRAID.md` should say which gate a worker runs when; the numbers above are the evidence.

Needs the user: scope: the braid's goal ("a one-file strand's gate takes minutes") holds for modules few tests import, not for hubs such as `src/braids/store.ts` (77 of 93 test files). Decide whether to accept that, or to narrow the pick for hubs (direct importers only), which would let more breakage through to CI.
