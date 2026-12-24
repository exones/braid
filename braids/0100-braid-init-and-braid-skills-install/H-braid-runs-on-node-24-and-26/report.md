# 0100/H: braid runs on Node.js 24 and 26

## What changed

- `package.json` `engines` is `>=24.15.0 <25 || >=26.13.0 <27`, the one place the range is written. `src/node-check.ts`, `scripts/Install-Skills.ps1`, `scripts/Install-NodeToolchain.ps1` and npm read it.
- The start line and the installer's line say "24 (24.15.0 or newer) or 26 (26.13.0 or newer)". A range the installer can't read is now said in one line instead of being skipped silently.
- `scripts/Test-Node.ps1` names the test files instead of the folder, and passes no `--test-force-exit` on Node.js 24 (see "Lost tests"). The `verify` job has `timeout-minutes: 90`.
- `scripts/Install-NodeToolchain.ps1` had to change: `verify` takes its Node.js from it. It still takes 26 by default; `BRAID_NODE_LINE=24` takes a supported 24 from `PATH` or stops, so a run can't use another Node.js unnoticed. The pin and the download are unchanged.
- CI: the `verify` job runs 26 and 24. New check `verify node 24 (ubuntu-latest)`; `verify node 24 (windows-latest)` runs only on `workflow_dispatch`. The two existing check names and their steps are unchanged.
- `first-run.yml`: the packed braid's first run also walks on 24 on Ubuntu; `node floor` expects the new line on 18 and 22 and a refusal on 24.14.1 and a working braid on 24.
- `scripts/Publish-Npm.ps1` always takes the 26 line, also from a shell that still has `BRAID_NODE_LINE=24`. It builds nothing: it publishes the tarball of an earlier package proof, with the Node.js and npm it selects. `release.yml` is unchanged.
- `test/skills-non-ascii.test.ts`: `braid skills install` into a home folder with `é思` in its path, twice, then removed.
- One code change for older 24 releases stays: two SQL queries in `src/trace/metrics-events.ts` use plain `?`.

## Why

The user chose Node.js 24 and 26 (D0100.1), so that nobody has to change their Node.js to try braid. The floor is 24.15.0 because of two `node:fs` faults on Windows with a non-ASCII path, which a user name with an accent is enough for: before 24.15.0 a recursive `cpSync` (`braid skills install`) copies nothing and says nothing ([nodejs/node#61878](https://github.com/nodejs/node/issues/61878)), and before 24.13.1 `rmSync` ends the process ([nodejs/node#58759](https://github.com/nodejs/node/issues/58759)). Found by the review from upstream's issues and changelog; not reproduced here. `import.meta.main` (24.2.0) stays the older lower limit. The docs advise a current 24 or 26 and name 24.15.0 only as the lowest that works.

## Release step for 0102 (Release candidate)

1. On the commit to be released, run `gh workflow run ci.yml --ref <branch>` (or "Run workflow" on the CI workflow, on that branch).
2. All four jobs must be green, none on the fast path: `verify (windows-latest)`, `verify (ubuntu-latest)`, `verify node 24 (windows-latest)`, `verify node 24 (ubuntu-latest)`.
3. Each log prints its Node.js version (`node v24.…` or `node v26.…`).

Tried with [run 51537031791](https://github.com/exones/braid/actions/runs/51537031791): all four green. It ran on 1b469b5a6, **before** the braid branch with `main` (0088) was merged into this strand. The coordinator arranges the Windows run on 24 for the final PR's head.

## Test counts

The final code (`Test-Node.ps1` without force exit on 24); cells are filled from the runs when they end:

| Job | Node.js | tests | pass | fail | skipped | Pester passed / failed / skipped |
|---|---|---|---|---|---|---|
| Windows, 24.15.0 (proof) | 24.15.0 | | | | | |
| Ubuntu, 24.15.0 (proof) | 24.15.0 | | | | | |
| Windows, newest 24 (proof) | | | | | | |
| Ubuntu, newest 24 (PR) | | | | | | |
| Windows, 26 (PR) | | | | | | |
| Ubuntu, 26 (PR) | | | | | | |

Before this round, at 760041515 (all with force exit): Ubuntu 26.15.1 reported 2807 tests, `verify node 24 (ubuntu-latest)` on 24.24.0 reported 2775 and was green, and Ubuntu on exactly 24.15.0 ([run 51548203815](https://github.com/exones/braid/actions/runs/51548203815), npm 11.12.1) reported 2806 with 0 failed; its Pester had 210 passed, 3 failed, 2 skipped, and the package proof passed.

## Lost tests

With `--test-force-exit`, a test file's process can end before its last results reach the runner: the run stays green with fewer tests. It is not an old-release fault: on 24.24.0, 32 were missing (the "T3's data in another shape keeps the folder: …" tests and the two after them), on 24.15.0 one ("braid board: pushes name the project when two listed projects share a repository name, …"). Upstream: [nodejs/node#64833](https://github.com/nodejs/node/issues/64833) (open) and [#67149](https://github.com/nodejs/node/issues/67149). `Test-Node.ps1` now leaves the flag out on 24. #64833 reports the loss on 26 too; 26 is left as it was (coordinator's decision), so a count on 26 can't be taken as proof of completeness by itself.

Without the flag nothing ends a file whose handle stays open; the `verify` job's time limit does, and outside CI whoever runs it. No file is known to hang. On 24.2.0 two files looked odd (`test/cli.test.ts`, `test/trace-events.test.ts`), and it was not a hang: the file's `after` hook ran before the tests registered after a top-level `await`, and removed their temporary folder. 24.15.0 and newer do not show that.

## Anything open

- **The floor proof is still to be read**, with the counts above: from the branch `tmp/0100-H-floor-proof` at this code, `verify:full` on exactly 24.15.0 on Ubuntu and Windows with the npm that release ships, and on the newest 24 on Windows. It also is the Windows run on 24 on the final code. The older runs on 24.2.0 no longer prove the floor.
- **The install policy and npm 11.12.1.** Node.js 24.15.0 ships it, and three tests in `test/pester/Install-Policy.Tests.ps1` fail with it: "refuses an unreviewed postinstall script", "skips a script that allowScripts sets to false" and "refuses a remote URL dependency". So that npm does not enforce `strict-allow-scripts`, `allowScripts` or `allow-remote`. The git rule holds. `scripts/Install-Skills.ps1` runs `npm ci` under this `.npmrc` on a user's machine, so this holds for a user too; the install still works, and the lockfile is gated by CI on a newer npm. The tests are unchanged, so `verify:full` on exactly 24.15.0 with its own npm ends red at Pester; the proof run then runs the Node tests and the package proof as separate steps. Whether that satisfies the box "whole `verify:full` passes" at the floor is the coordinator's call.
- No CI job runs the floor itself. A later change that needs a newer 24 goes unnoticed.
- `test/board-sweep.test.ts:332` (from 0088) was red after the merge, against the `clean-sweep:` placeholder line of the braid branch's BRAID.md template. The test now takes a text's own line out first; the template and the sweep are unchanged.

## Docs

- Updated: `README.md`, `docs/getting-started.md` (which versions run braid), `docs/cli.md` (the line), `docs/development.md` (versions, `BRAID_NODE_LINE`, the Windows run, which script chooses Node.js and npm, the install policy on an older npm), `docs/decisions.md` (D0100.1, D26), `docs/ci-plan-only.md`, `AGENTS.md` (the range only).
- Checked and unchanged: `docs/board.md`, `docs/autonomy.md`, `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md` (development, build and release stay on 26), the help text (names no version), `BRAID.md`.

For later items:

- A floor job in CI (the Node tests on exactly 24.15.0, weekly or before a release).
- Making `verify node 24 (ubuntu-latest)` a required check (`ci.checks` in `BRAID.md`): the user's choice, asked at the final PR. `AGENTS.md` and CI changes are listed there too.

Needs the user: none

## Impact

- components: braid runs on Node.js 24 from 24.15.0; two metrics queries take plain SQL parameters; a publish takes the 26 line.
- install: `engines` and the installer's check accept 24.15.0 up to 25; the installer says when it can't read the range.
- upgrade: nothing stored changes; data braid wrote loads as before.
- docs: the files under "Docs".
- client communication: README says braid runs on 24 and 26.

## Verified

- The type check passes on this code (`npm run typecheck`).
- Node 24 (24.24.0) on Ubuntu and Windows, whole `verify:full`, before the merge and with force exit (see "Lost tests"): [run 51537031791](https://github.com/exones/braid/actions/runs/51537031791) on 1b469b5a6.
- The line on 18 and 22, and the first run on 24: `node floor` and `first run (ubuntu-latest, Node 24)` in [run 51536991009](https://github.com/exones/braid/actions/runs/51536991009). Before the change 24 stopped with 0100/C's line ([run 51489322179](https://github.com/exones/braid/actions/runs/51489322179)).
- Both `verify` jobs on 26 keep their names and passed on the PR: [run 51530423598](https://github.com/exones/braid/actions/runs/51530423598) on ac7555116.
- A dispatch works before `main` has the trigger: the runs above started with `gh workflow run`.
- On 24.2.0, no longer the floor: [run 51537020159](https://github.com/exones/braid/actions/runs/51537020159), [run 51545585335](https://github.com/exones/braid/actions/runs/51545585335) and [run 51533608009](https://github.com/exones/braid/actions/runs/51533608009).

## Assumed or not checked

- The floor proof, the Windows run on the newest 24 and CI on this head: not waited for.
- inferred: the two Windows faults of `node:fs`, from upstream's issues and changelog; not reproduced.
- inferred: that no test file hangs on 24 without force exit, from the runs on 24.2.0 without it; the proof run shows it.
- Not run locally: any test, gate or build (the PM's temporary rule for this machine).
- Node.js 25 and 27: covered by the unit and Pester tests of the range only.
