# 0100/H: braid runs on Node.js 24 and 26

## What changed

- `package.json` `engines` is `>=24.22.0 <25 || >=26.13.0 <27`, the one place the range is written. `src/node-check.ts`, `scripts/Install-Skills.ps1`, `scripts/Install-NodeToolchain.ps1` and npm read it.
- The start line and the installer's line say "24 (24.22.0 or newer) or 26 (26.13.0 or newer)". A range the installer can't read is now said in one line instead of being skipped silently.
- `scripts/Test-Node.ps1` names the test files instead of the folder, and passes no `--test-force-exit` on Node.js 24 (see "Lost tests"). The `verify` job has `timeout-minutes: 90`.
- `scripts/Install-NodeToolchain.ps1` had to change: `verify` takes its Node.js from it. It still takes 26 by default; `BRAID_NODE_LINE=24` takes a supported 24 from `PATH` or stops, so a run can't use another Node.js unnoticed. The pin and the download are unchanged.
- CI: the `verify` job runs 26 and 24. New check `verify node 24 (ubuntu-latest)`; `verify node 24 (windows-latest)` runs only on `workflow_dispatch`. The two existing check names and their steps are unchanged.
- `first-run.yml`: the packed braid's first run also walks on 24 on Ubuntu; `node floor` expects the new line on 18 and 22 and a refusal on 24.21.0 and a working braid on 24.
- `scripts/Publish-Npm.ps1` always takes the 26 line, also from a shell that still has `BRAID_NODE_LINE=24`. It builds nothing: it publishes the tarball of an earlier package proof, with the Node.js and npm it selects. `release.yml` is unchanged.
- `test/skills-non-ascii.test.ts`: `braid skills install` into a home folder with `é思` in its path, twice, then removed.
- One code change for older 24 releases stays: two SQL queries in `src/trace/metrics-events.ts` use plain `?`.

## Why

The user chose Node.js 24 and 26 (D0100.1), so that nobody has to change their Node.js to try braid. The floor is 24.22.0, the coordinator's decision after the PM's (crunchy-pillow-4i68): no install rule is given up, no guard and no workaround is built. What rules out each lower one:

- Up to 24.20.0 on Windows, `rmSync` does not retry `EPERM` and waits a thousandth of the delay, so a folder busy for a moment fails at once; `braid clean` relies on the retries. Measured: `test/readiness.test.ts`'s cleanup failed on 24.15.0 and 24.20.0 and passed on 24.24.0; the cause is read from `RmSync` in Node's `src/node_file.cc`. Fixed in 24.21.0.
- 24.21.0 can throw while wording a failed `rmSync` on a path the system's code page can't hold (inferred from the source). Fixed in 24.22.0 ([nodejs/node#61233](https://github.com/nodejs/node/pull/61233)), which also removes read-only files on Windows ([nodejs/node#64453](https://github.com/nodejs/node/pull/64453)).
- 24.18 and 24.19 ship npm 11.16.0 and 11.17.0, which stop `npm ci` with ESTRICTALLOWSCRIPTS over the macOS-only optional `fsevents` (measured on 24.18.0; fixed in npm 11.18.0, [npm/cli#9602](https://github.com/npm/cli/pull/9602)).
- 24.15 to 24.17 ship npm 11.12.1 or 11.13.0, which don't know `strict-allow-scripts` and `allow-remote` (measured on 24.15.0; inferred for 24.16 and 24.17 from the npm they ship).

Older lower limits: before 24.15.0 a recursive `cpSync` to a non-ASCII path on Windows copies nothing ([nodejs/node#61878](https://github.com/nodejs/node/issues/61878)) and before 24.13.1 `rmSync` ends the process there ([nodejs/node#58759](https://github.com/nodejs/node/issues/58759)); both from upstream's issues and changelog. `import.meta.main` came in 24.2.0. The docs advise a current 24 or 26.

## Release step for 0102 (Release candidate)

1. On the commit to be released, run `gh workflow run ci.yml --ref <branch>` (or "Run workflow" on the CI workflow, on that branch).
2. All four jobs must be green, none on the fast path: `verify (windows-latest)`, `verify (ubuntu-latest)`, `verify node 24 (windows-latest)`, `verify node 24 (ubuntu-latest)`.
3. Each log prints its Node.js version (`node v24.…` or `node v26.…`).

Last tried by hand with [run 51537031791](https://github.com/exones/braid/actions/runs/51537031791): all four green. It ran on 1b469b5a6, **before** the braid branch with `main` (0088) was merged into this strand and before the floor moved, on Node.js 24.24.0. Since then Windows on 24 has run only through a temporary push trigger (see "Test counts"). The coordinator arranges the Windows run on 24 for the final PR's head.

## Test counts

35d1f4ba2 is the final code; the commit after it adds this report and renames a variable in one Pester test. Node tests on the left, Pester on the right:

| Job | Node.js | tests | pass | fail | skipped | Pester passed / failed / skipped |
|---|---|---|---|---|---|---|
| Windows, floor (proof, 35d1f4ba2) | 24.22.0 | 2807 | 2804 | 0 | 3 | 218 / 0 / 0 |
| Ubuntu, floor (proof, 35d1f4ba2) | 24.22.0 | 2807 | 2803 | 0 | 4 | 216 / 0 / 2 |
| Ubuntu, newest 24 (PR, 35d1f4ba2) | 24.24.0 | 2807 | 2803 | 0 | 4 | 216 / 0 / 2 |
| Windows, newest 24 (proof, 93fe83b12) | 24.24.0 | 2807 | 2804 | 0 | 3 | 218 / 0 / 0 |
| Windows, 26 (PR, 35d1f4ba2) | 26.15.1 | 2807 | 2804 | 0 | 3 | 218 / 0 / 0 |
| Ubuntu, 26 (PR, 35d1f4ba2) | 26.15.1 | 2807 | 2803 | 0 | 4 | 216 / 0 / 2 |
| Windows, rejected floor (8f9bea4f8) | 24.20.0 | 2808 | 2804 | 1 | 3 | 218 / 0 / 0 |
| Ubuntu, rejected floor (8f9bea4f8) | 24.20.0 | 2807 | 2803 | 0 | 4 | 216 / 0 / 2 |

- 35d1f4ba2: the PR's runs ([run 51581146255](https://github.com/exones/braid/actions/runs/51581146255)) had all 10 checks green, `verify (windows-latest)` and the macOS first run included. The floor proof is [run 51581149137](https://github.com/exones/braid/actions/runs/51581149137): npm 11.19.1, one pass, no help steps, from a temporary branch whose only difference was `ci.yml` (push trigger, the two 24.22.0 jobs).
- Skipped tests, each for its platform, the same on 24 and 26. Ubuntu, Node: the ACL with another `whoami` first on `PATH`, the batch file's arguments, the look for a killed gate's command, and `clean` with a worktree in use (all Windows'). Ubuntu, Pester: the warm store run directly, and the repository on another drive (both Windows'). Windows, Node: the unreadable skip-worktree file and the unreadable new file (both need Linux), and `SIGTERM` to `braid gate` (Windows has none).
- 8f9bea4f8, 24.20.0 ([run 51565455481](https://github.com/exones/braid/actions/runs/51565455481)): Ubuntu green; on Windows one test failed, `test/readiness.test.ts`'s cleanup with `EPERM`, and the job was then cancelled at 90 minutes because the proof's extra steps ran the Node tests again.
- 8f9bea4f8, the PR's checks: 9 of 10 green. `verify (windows-latest)` on 26 failed on one test this PR doesn't touch, `test/board-release-last-word.test.ts:230`; noted as leftover 2026-12-24-xfbj. It passed at 35d1f4ba2.

Before the force exit was dropped on 24, at 760041515: Ubuntu 26.15.1 reported 2807 tests, `verify node 24 (ubuntu-latest)` on 24.24.0 reported 2775 and was green.

## Lost tests

With `--test-force-exit`, a test file's process can end before its last results reach the runner: the run stays green with fewer tests. It is not an old-release fault: on 24.24.0, 32 were missing (the "T3's data in another shape keeps the folder: …" tests and the two after them), on 24.15.0 one ("braid board: pushes name the project when two listed projects share a repository name, …"). Upstream: [nodejs/node#64833](https://github.com/nodejs/node/issues/64833) (open) and [#67149](https://github.com/nodejs/node/issues/67149). `Test-Node.ps1` now leaves the flag out on 24. #64833 reports the loss on 26 too; 26 is left as it was (coordinator's decision), so a count on 26 can't be taken as proof of completeness by itself.

Without the flag nothing ends a file whose handle stays open; the `verify` job's time limit does, and outside CI whoever runs it. No file is known to hang. On 24.2.0 two files looked odd (`test/cli.test.ts`, `test/trace-events.test.ts`), and it was not a hang: the file's `after` hook ran before the tests registered after a top-level `await`, and removed their temporary folder. 24.15.0 and newer do not show that.

## Anything open

- **The install rules, and an install from a checkout, need npm 11.18 or later**, for someone who installed another npm over the bundled one.
- No CI job runs the floor itself. A later change that needs a newer 24 goes unnoticed.
- `test/board-sweep.test.ts:332` (from 0088) was red after the merge, against the `clean-sweep:` placeholder line of the braid branch's BRAID.md template. The test now takes a text's own line out first; the template and the sweep are unchanged.

## Docs

- Updated: `README.md`, `docs/getting-started.md` (which versions run braid), `docs/cli.md` (the line), `docs/development.md` (versions, `BRAID_NODE_LINE`, the Windows run, which script chooses Node.js and npm, the install policy on an older npm), `docs/decisions.md` (D0100.1, D26), `docs/ci-plan-only.md`, `AGENTS.md` (the range only).
- Checked and unchanged: `docs/board.md`, `docs/autonomy.md`, `docs/braids-format.md`, `docs/roadmap.md`, `docs/npm-distribution.md` (development, build and release stay on 26), the help text (names no version), `BRAID.md`.

For later items:

- A floor job in CI (the Node tests on exactly 24.22.0, weekly or before a release).
- On macOS `npm ci` from a checkout, so `Install-Skills.ps1` too, is refused over `fsevents`' install script on any npm that enforces `strict-allow-scripts`; `first-run.yml` works around it with `--ignore-scripts` (inferred for `Install-Skills.ps1`, not run on macOS).
- [nodejs/node#64833](https://github.com/nodejs/node/issues/64833): `--test-force-exit` can lose test results on Node.js 26 too, where `scripts/Test-Node.ps1` still passes it. A green run on 26 may then have left tests out, a failing one among them. Compare counts between runs, or drop the flag on 26 as on 24.
- Making `verify node 24 (ubuntu-latest)` a required check (`ci.checks` in `BRAID.md`): the user's choice, asked at the final PR. `AGENTS.md` and CI changes are listed there too.

Needs the user: none

## Impact

- components: braid runs on Node.js 24 from 24.22.0; two metrics queries take plain SQL parameters; a publish takes the 26 line.
- install: `engines` and the installer's check accept 24.22.0 up to 25; the installer says when it can't read the range.
- upgrade: nothing stored changes; data braid wrote loads as before.
- docs: the files under "Docs".
- client communication: README says braid runs on 24 and 26.

## Verified

- The type check passes on the final code: `npm run typecheck`, exit 0.
- On Node.js 24 the whole `verify:full` passes on Ubuntu and Windows, on exactly the floor, 24.22.0, with its own npm, the install-rule tests included: [run 51581149137](https://github.com/exones/braid/actions/runs/51581149137) (versions, counts and skips read in the job logs).
- The `verify` jobs on 26 keep their names and steps and pass, and so do 24 on Ubuntu, `node floor`, and the first runs on 24, Windows, Ubuntu and macOS, at 35d1f4ba2: [run 51581146255](https://github.com/exones/braid/actions/runs/51581146255) and the PR's checks.
- The start line and the installer accept and refuse the same versions, 24.21.0 refused and 24.22.0 taken: `test/node-check.test.ts` and `test/pester/Install-Skills.Tests.ps1` in the same runs.
- Before the change 24 stopped with 0100/C's line ([run 51489322179](https://github.com/exones/braid/actions/runs/51489322179)).
- A dispatch works before `main` has the trigger: [run 51537031791](https://github.com/exones/braid/actions/runs/51537031791) on 1b469b5a6, all four jobs green.
- The newest 24 (24.24.0) on Windows, whole `verify:full` without lost tests, at 93fe83b12: [run 51556387027](https://github.com/exones/braid/actions/runs/51556387027) (read by the coordinator).
- 24.18.0 is too low: `npm ci` refuses it, [run 51556387027](https://github.com/exones/braid/actions/runs/51556387027) (read by the coordinator).
- 24.20.0 is too low: on Windows a `rmSync` with retries fails at once, [run 51565455481](https://github.com/exones/braid/actions/runs/51565455481) (the failure and the counts read in the job logs); the same test failed on 24.15.0 ([run 51555431804](https://github.com/exones/braid/actions/runs/51555431804), read by the coordinator).

## Assumed or not checked

- CI on the last commit (this report and the renamed variable): not waited for.
- inferred: that 24.21.0 is too low, from the fault of its error text in Node's source; not reproduced, and no run on it. Which release fixed each Node fault is the coordinator's reading of the source and changelog.
- inferred: that npm on 24.16 and 24.17 lacks the two install rules, from the versions they ship; 24.15.0 was measured.
- assumed: the npm each Node.js release bundles and the npm release with the `fsevents` fix, as nodejs.org's release index and npm/cli#9602 say.
- inferred: the two older Windows faults of `node:fs`, from upstream's issues and changelog; not reproduced.
- inferred: that no test file hangs on 24 without force exit; no job hit the limit.
- Not run locally: any test, gate or build (the PM's temporary rule for this machine).
- Node.js 25 and 27: covered by the unit and Pester tests of the range only.
