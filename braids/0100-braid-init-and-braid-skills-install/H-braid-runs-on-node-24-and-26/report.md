# 0100/H: braid runs on Node.js 24 and 26

## What changed

- `package.json` `engines` is `>=24.2.0 <25 || >=26.13.0 <27`, the one place the range is written. `src/node-check.ts`, `scripts/Install-Skills.ps1`, `scripts/Install-NodeToolchain.ps1` and npm read it.
- The start line and the installer's line say "24 (24.2.0 or newer) or 26 (26.13.0 or newer)".
- `scripts/Test-Node.ps1` names the test files instead of the folder.
- `scripts/Install-NodeToolchain.ps1` had to change: `verify` takes its Node.js from it. It still takes 26 by default; `BRAID_NODE_LINE=24` takes a supported 24 from `PATH` or stops, so a run can't use another Node.js unnoticed. The pin and the download are unchanged.
- CI: the `verify` job runs 26 and 24. New check `verify node 24 (ubuntu-latest)`; `verify node 24 (windows-latest)` runs only on `workflow_dispatch`. The two existing check names and their steps are unchanged.
- `first-run.yml`: the packed braid's first run also walks on 24 on Ubuntu; `node floor` expects the new line on 18 and 22 and a working braid on 24.
- Two code fixes that 24.2.0 needs: two SQL queries in `src/trace/metrics-events.ts` used `?1`/`?2`, which its `node:sqlite` doesn't bind; `src/braids/artifacts.ts` (from 0088) now removes a link with `unlinkSync`, because `rmSync` before 24.13.1 refuses a link to a folder.

## Why

The user chose Node.js 24 and 26 (D0100.1), so that nobody has to change their Node.js to try braid. The floor is 24.2.0: `import.meta.main`, which starts the CLI, came in it, so an older 24 would exit 0 and do nothing. The docs advise a current 24 or 26 and name 24.2.0 only as the lowest that works.

## Release step for 0102 (Release candidate)

1. On the commit to be released, run `gh workflow run ci.yml --ref <branch>` (or "Run workflow" on the CI workflow, on that branch).
2. All four jobs must be green, none on the fast path: `verify (windows-latest)`, `verify (ubuntu-latest)`, `verify node 24 (windows-latest)`, `verify node 24 (ubuntu-latest)`.
3. Each log prints its Node.js version (`node v24.…` or `node v26.…`).

Tried with [run 51537031791](https://github.com/exones/braid/actions/runs/51537031791): all four green. It ran on 1b469b5a6, **before** the braid branch with `main` (0088) was merged into this strand. The coordinator arranges the Windows run on 24 for the final PR's head.

## Test counts

Full `verify:full` on 1b469b5a6 (before the merge of 0088):

| Job | Node.js | tests | pass | fail | skipped | Pester passed / skipped |
|---|---|---|---|---|---|---|
| Windows, 24 | 24.24.0 | 2521 | 2520 | 0 | 1 | 213 / 0 |
| Windows, 26 | 26.15.1 | 2521 | 2520 | 0 | 1 | 213 / 0 |
| Ubuntu, 24 | 24.24.0 | 2521 | 2517 | 0 | 4 | 211 / 2 |
| Ubuntu, 26 | 26.15.1 | 2521 | 2517 | 0 | 4 | 211 / 2 |

No suite is skipped. The skipped tests are the same number on 24 and 26 on each system. The package proof passed in all four.

## Anything open

- **CI on this head is expected to be red, from the merge and not from Node.js.** `test/board-sweep.test.ts:332` (from 0088) adds `clean-sweep: on` at the top of the BRAID.md template, and the template on the braid branch (from 0100) has its own `clean-sweep:` placeholder line further down, which counts instead. Not fixed here: a test and a template this strand didn't touch.
- **npm 11.3.0 and the install policy.** On exactly 24.2.0 with its own npm, four tests in `test/pester/Install-Policy.Tests.ps1` fail (unreviewed postinstall, `allowScripts` false, git dependency, remote dependency): that npm doesn't enforce those `.npmrc` keys ([run 51530383362](https://github.com/exones/braid/actions/runs/51530383362)). They are about the npm braid is developed with, so they are unchanged and don't move the floor. The full floor run took npm 11.21.3.
- **On 24.2.0 the test runner loses results.** With `--test-force-exit`, tests registered after a top-level `await` can be dropped from the report, because the file's `after` hook runs first: the run looks green with six results missing. Latest 24 reports all. The floor run on the merged code therefore used `node --test` without force exit, with the `after` hooks of `test/cli.test.ts` and `test/trace-events.test.ts` turned into exit hooks in that run only.
- No CI job runs the floor itself. A later change that needs a newer 24 goes unnoticed, as the two fixes above would have.

## Docs

- Updated: `README.md`, `docs/getting-started.md` (which versions run braid), `docs/cli.md` (the line), `docs/development.md` (versions, `BRAID_NODE_LINE`, the Windows run, which script chooses Node.js and npm, the install policy on an older npm), `docs/decisions.md` (D0100.1, D26), `docs/ci-plan-only.md`, `AGENTS.md` (the range only).
- Checked and unchanged: `docs/board.md`, `docs/autonomy.md`, `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md` (development, build and release stay on 26), the help text (names no version), `BRAID.md`.

For later items:

- A floor job in CI (the Node tests on exactly 24.2.0, weekly or before a release), after the tests that register behind a top-level `await` are reordered.
- Making `verify node 24 (ubuntu-latest)` a required check (`ci.checks` in `BRAID.md`): the user's choice, asked at the final PR. `AGENTS.md` and CI changes are listed there too.

Needs the user: none

## Impact

- components: braid runs on Node.js 24 from 24.2.0; `braid clean` removes a linked folder in artifacts with `unlinkSync`; two metrics queries take plain SQL parameters.
- install: `engines` and the installer's check accept 24.2.0 up to 25.
- upgrade: nothing stored changes; data braid wrote loads as before.
- docs: the files under "Docs".
- client communication: README says braid runs on 24 and 26.

## Verified

- Node 24 on Ubuntu and Windows, whole `verify:full`, with the counts above: [run 51537031791](https://github.com/exones/braid/actions/runs/51537031791) on 1b469b5a6, and `verify node 24 (ubuntu-latest)` on the PR ([run 51536990995](https://github.com/exones/braid/actions/runs/51536990995)).
- Exactly 24.2.0, whole `verify:full` with npm 11.21.3, before the merge: [run 51537020159](https://github.com/exones/braid/actions/runs/51537020159): 2515 tests reported, 0 fail; Pester 211 passed (six results not reported, see "Anything open").
- Exactly 24.2.0, the whole Node suite on the merged code with the `unlinkSync` fix, without force exit: [run 51545585335](https://github.com/exones/braid/actions/runs/51545585335): 2805 tests, 2800 pass, 1 fail (`board-sweep`, above), 4 skipped. The build (`tsc`) passed in it.
- The `rmSync` fault: the same run without the fix failed `artifacts-prune` ([run 51544136752](https://github.com/exones/braid/actions/runs/51544136752)).
- 24.1.0 is refused with the line, and the packed braid goes from an empty folder to a planned braid on 24.2.0 with its own npm: [run 51533608009](https://github.com/exones/braid/actions/runs/51533608009).
- The line on 18 and 22, and the first run on 24: `node floor` and `first run (ubuntu-latest, Node 24)` in [run 51536991009](https://github.com/exones/braid/actions/runs/51536991009). Before the change 24 stopped with 0100/C's line ([run 51489322179](https://github.com/exones/braid/actions/runs/51489322179)).
- `braid` and `Install-Skills.ps1` accept and refuse the same versions: `test/node-check.test.ts` and `test/pester/Install-Skills.Tests.ps1`, in the `verify` jobs above.
- Both `verify` jobs on 26 keep their names and passed on the PR: [run 51530423598](https://github.com/exones/braid/actions/runs/51530423598) on ac7555116.
- A dispatch works before `main` has the trigger: the runs above started with `gh workflow run`.
- The temporary branch is deleted: `git ls-remote --heads origin 'tmp/0100*'` printed nothing.

## Assumed or not checked

- CI on the final head: not waited for.
- inferred: `board-sweep.test.ts:332` fails on every Node.js version, from the duplicate `clean-sweep` key; it was run on 24.2.0 only.
- Not run: the worker gate and any test locally (the PM's temporary rule for this machine).
- Pester and the package proof on the merged code: left to the PR's CI.
- Windows on 24 on the merged code: not run; the coordinator arranges it.
- Node.js 25 and 27: covered by the unit and Pester tests of the range only.
