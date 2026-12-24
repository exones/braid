# 0100/H: braid runs on Node.js 24 and 26

## What changed

- `package.json` `engines` is `>=24.20.0 <25 || >=26.13.0 <27`, the one place the range is written. `src/node-check.ts`, `scripts/Install-Skills.ps1`, `scripts/Install-NodeToolchain.ps1` and npm read it.
- The start line and the installer's line say "24 (24.20.0 or newer) or 26 (26.13.0 or newer)". A range the installer can't read is now said in one line instead of being skipped silently.
- `scripts/Test-Node.ps1` names the test files instead of the folder, and passes no `--test-force-exit` on Node.js 24 (see "Lost tests"). The `verify` job has `timeout-minutes: 90`.
- `scripts/Install-NodeToolchain.ps1` had to change: `verify` takes its Node.js from it. It still takes 26 by default; `BRAID_NODE_LINE=24` takes a supported 24 from `PATH` or stops, so a run can't use another Node.js unnoticed. The pin and the download are unchanged.
- CI: the `verify` job runs 26 and 24. New check `verify node 24 (ubuntu-latest)`; `verify node 24 (windows-latest)` runs only on `workflow_dispatch`. The two existing check names and their steps are unchanged.
- `first-run.yml`: the packed braid's first run also walks on 24 on Ubuntu; `node floor` expects the new line on 18 and 22 and a refusal on 24.19.0 and a working braid on 24.
- `scripts/Publish-Npm.ps1` always takes the 26 line, also from a shell that still has `BRAID_NODE_LINE=24`. It builds nothing: it publishes the tarball of an earlier package proof, with the Node.js and npm it selects. `release.yml` is unchanged.
- `test/skills-non-ascii.test.ts`: `braid skills install` into a home folder with `é思` in its path, twice, then removed.
- One code change for older 24 releases stays: two SQL queries in `src/trace/metrics-events.ts` use plain `?`.

## Why

The user chose Node.js 24 and 26 (D0100.1), so that nobody has to change their Node.js to try braid. The floor is 24.20.0: the first Node.js 24 whose bundled npm (11.19.0) installs a checkout under `.npmrc`'s rules, so no install rule is given up and no guard is built. It follows the PM's decision (crunchy-pillow-4i68: the lowest 24 where the install rules hold) and the run on 24.18.0:

- 24.15 to 24.17 ship npm 11.12.1 or 11.13.0, which don't know `strict-allow-scripts` and `allow-remote`.
- 24.18 ships npm 11.16.0 and 24.19 ships 11.17.0. On 24.18.0, `npm ci` itself stops with ESTRICTALLOWSCRIPTS over `fsevents@2.3.3`, a macOS-only optional package that isn't installed there, on Ubuntu and Windows ([run 51556387027](https://github.com/exones/braid/actions/runs/51556387027)). So `Install-Skills.ps1` would fail for a user on it. The red Node tests after it only miss `dist/`. npm fixed it in 11.18.0 ([npm/cli#9602](https://github.com/npm/cli/pull/9602)). The root `package.json` must not declare `allowScripts` (`Install-Policy.Tests.ps1`), so there is no entry for `fsevents`.

Older lower limits: on Windows with a non-ASCII path, before 24.15.0 a recursive `cpSync` copies nothing ([nodejs/node#61878](https://github.com/nodejs/node/issues/61878)) and before 24.13.1 `rmSync` ends the process ([nodejs/node#58759](https://github.com/nodejs/node/issues/58759)); both from upstream's issues and changelog, not reproduced here. `import.meta.main` came in 24.2.0. The docs advise a current 24 or 26.

## Release step for 0102 (Release candidate)

1. On the commit to be released, run `gh workflow run ci.yml --ref <branch>` (or "Run workflow" on the CI workflow, on that branch).
2. All four jobs must be green, none on the fast path: `verify (windows-latest)`, `verify (ubuntu-latest)`, `verify node 24 (windows-latest)`, `verify node 24 (ubuntu-latest)`.
3. Each log prints its Node.js version (`node v24.…` or `node v26.…`).

Tried with [run 51537031791](https://github.com/exones/braid/actions/runs/51537031791): all four green. It ran on 1b469b5a6, **before** the braid branch with `main` (0088) was merged into this strand. The coordinator arranges the Windows run on 24 for the final PR's head.

## Test counts

The final code differs from 93fe83b12 only in the floor. Node tests on the left, Pester on the right:

| Job | Node.js | tests | pass | fail | skipped | Pester passed / failed / skipped |
|---|---|---|---|---|---|---|
| Windows, 24.20.0 (proof) | 24.20.0 | | | | | |
| Ubuntu, 24.20.0 (proof) | 24.20.0 | | | | | |
| Windows, newest 24 (proof, 93fe83b12) | 24.24.0 | 2807 | 2804 | 0 | 3 | 218 / 0 / 0 |
| Ubuntu, newest 24 (PR, 93fe83b12) | 24.24.0 | 2807 | 2803 | 0 | 4 | 216 / 0 / 2 |
| Windows, 26 (PR, 93fe83b12) | 26.15.1 | 2807 | 2804 | 0 | 3 | 218 / 0 / 0 |
| Ubuntu, 26 (PR, 93fe83b12) | 26.15.1 | 2807 | 2803 | 0 | 4 | 216 / 0 / 2 |

The PR's runs are [run 51556388331](https://github.com/exones/braid/actions/runs/51556388331), all 10 checks green, the macOS first run too; the proof on the newest 24 is in [run 51556387027](https://github.com/exones/braid/actions/runs/51556387027).

Before the force exit was dropped on 24, at 760041515: Ubuntu 26.15.1 reported 2807 tests, `verify node 24 (ubuntu-latest)` on 24.24.0 reported 2775 and was green.

## Lost tests

With `--test-force-exit`, a test file's process can end before its last results reach the runner: the run stays green with fewer tests. It is not an old-release fault: on 24.24.0, 32 were missing (the "T3's data in another shape keeps the folder: …" tests and the two after them), on 24.15.0 one ("braid board: pushes name the project when two listed projects share a repository name, …"). Upstream: [nodejs/node#64833](https://github.com/nodejs/node/issues/64833) (open) and [#67149](https://github.com/nodejs/node/issues/67149). `Test-Node.ps1` now leaves the flag out on 24. #64833 reports the loss on 26 too; 26 is left as it was (coordinator's decision), so a count on 26 can't be taken as proof of completeness by itself.

Without the flag nothing ends a file whose handle stays open; the `verify` job's time limit does, and outside CI whoever runs it. No file is known to hang. On 24.2.0 two files looked odd (`test/cli.test.ts`, `test/trace-events.test.ts`), and it was not a hang: the file's `after` hook ran before the tests registered after a top-level `await`, and removed their temporary folder. 24.15.0 and newer do not show that.

## Anything open

- **The floor proof is still to be read**, the empty rows above: `verify:full` on exactly 24.20.0 with its own npm on Ubuntu and Windows, from the branch `tmp/0100-H-floor-proof`.
- **The install rules, and an install from a checkout, need npm 11.18 or later**, for someone who installed another npm over the bundled one.
- No CI job runs the floor itself. A later change that needs a newer 24 goes unnoticed.
- `test/board-sweep.test.ts:332` (from 0088) was red after the merge, against the `clean-sweep:` placeholder line of the braid branch's BRAID.md template. The test now takes a text's own line out first; the template and the sweep are unchanged.

## Docs

- Updated: `README.md`, `docs/getting-started.md` (which versions run braid), `docs/cli.md` (the line), `docs/development.md` (versions, `BRAID_NODE_LINE`, the Windows run, which script chooses Node.js and npm, the install policy on an older npm), `docs/decisions.md` (D0100.1, D26), `docs/ci-plan-only.md`, `AGENTS.md` (the range only).
- Checked and unchanged: `docs/board.md`, `docs/autonomy.md`, `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md` (development, build and release stay on 26), the help text (names no version), `BRAID.md`.

For later items:

- A floor job in CI (the Node tests on exactly 24.20.0, weekly or before a release).
- On macOS `npm ci` from a checkout, so `Install-Skills.ps1` too, is refused over `fsevents`' install script on any npm that enforces `strict-allow-scripts`; `first-run.yml` works around it with `--ignore-scripts` (inferred for `Install-Skills.ps1`, not run on macOS).
- [nodejs/node#64833](https://github.com/nodejs/node/issues/64833): `--test-force-exit` can lose test results on Node.js 26 too, where `scripts/Test-Node.ps1` still passes it. A green run on 26 may then have left tests out, a failing one among them. Compare counts between runs, or drop the flag on 26 as on 24.
- Making `verify node 24 (ubuntu-latest)` a required check (`ci.checks` in `BRAID.md`): the user's choice, asked at the final PR. `AGENTS.md` and CI changes are listed there too.

Needs the user: none

## Impact

- components: braid runs on Node.js 24 from 24.20.0; two metrics queries take plain SQL parameters; a publish takes the 26 line.
- install: `engines` and the installer's check accept 24.20.0 up to 25; the installer says when it can't read the range.
- upgrade: nothing stored changes; data braid wrote loads as before.
- docs: the files under "Docs".
- client communication: README says braid runs on 24 and 26.

## Verified

- The type check passes on this code (`npm run typecheck`).
- Node 24 (24.24.0) on Ubuntu and Windows, whole `verify:full`, before the merge and with force exit (see "Lost tests"): [run 51537031791](https://github.com/exones/braid/actions/runs/51537031791) on 1b469b5a6.
- The line on 18 and 22, and the first run on 24: `node floor` and `first run (ubuntu-latest, Node 24)` in [run 51536991009](https://github.com/exones/braid/actions/runs/51536991009). Before the change 24 stopped with 0100/C's line ([run 51489322179](https://github.com/exones/braid/actions/runs/51489322179)).
- Both `verify` jobs on 26 keep their names and passed on the PR: [run 51530423598](https://github.com/exones/braid/actions/runs/51530423598) on ac7555116.
- A dispatch works before `main` has the trigger: the runs above started with `gh workflow run`.
- The newest 24 (24.24.0) and 26 (26.15.1), Ubuntu and Windows, whole `verify:full` without lost tests, at 93fe83b12: [run 51556388331](https://github.com/exones/braid/actions/runs/51556388331) and [run 51556387027](https://github.com/exones/braid/actions/runs/51556387027) (read by the coordinator; counts above).
- 24.18.0 is too low: `npm ci` refuses it, [run 51556387027](https://github.com/exones/braid/actions/runs/51556387027) (read by the coordinator).
- On 24.2.0, no longer the floor: [run 51537020159](https://github.com/exones/braid/actions/runs/51537020159), [run 51545585335](https://github.com/exones/braid/actions/runs/51545585335) and [run 51533608009](https://github.com/exones/braid/actions/runs/51533608009).

## Assumed or not checked

- The floor proof on 24.20.0 and CI on this head: not waited for.
- assumed: the npm each Node.js release bundles and the npm release with the fix, as nodejs.org's release index (11.19.0 in 24.20.0) and npm/cli#9602 say.
- inferred: the two Windows faults of `node:fs`, from upstream's issues and changelog; not reproduced.
- inferred: that no test file hangs on 24 without force exit; no job hit the limit on 24.24.0 at 93fe83b12.
- Not run locally: any test, gate or build (the PM's temporary rule for this machine).
- Node.js 25 and 27: covered by the unit and Pester tests of the range only.
