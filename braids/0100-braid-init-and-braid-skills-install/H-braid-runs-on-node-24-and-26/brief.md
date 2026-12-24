---
id: '0100/H'
title: "braid runs on Node 24 and 26"
status: Planned
labels: ["kind:story", "tier:M", "ask:process"]
dependencies: ['0100/C']
order: 38
---

## Goal

Someone with Node.js 24 installs and runs braid as well as someone with Node.js 26: nobody has to change their Node.js to try braid, and braid works inside a project pinned to 24. Every change is tested on both.

Expected size: about 200 lines in 14 files, most of them ranges, tests and CI.

## Start here

- 0100/C's `report.md` ("Node 24 result", "Open"): the Node test suite passed on 24.24.0 on Windows and Ubuntu; what was in the way and what was not run.
- `src/node-check.ts` (`satisfies` reads one `>=x <y` range) and `test/node-check.test.ts`.
- `scripts/Install-Skills.ps1` `Get-MissingTool`: its own reading of the range. With a range it can't read it checks nothing, silently.
- `scripts/Install-NodeToolchain.ps1` `Test-BraidNodeInRange` (26 only) and D26 in `docs/decisions.md`.
- `.github/workflows/ci.yml` (`verify`, its fast path and `JOB_NAME`) and `.github/workflows/first-run.yml` (`node floor`).

## Change

- `package.json` `engines`: Node 24 from its floor up to 25, or 26.13.0 up to 27. 25 stays out. The floor is the lowest 24.x that what the code uses allows and the full run proves, not a guess: list the newest Node.js features braid and its packages need with the 24.x each came in, then run the suite there. The worker writes the version and why into this brief's plan. Known so far: 24.24.0 passes the Node tests.
- Shared: the `engines` range, read by `src/node-check.ts`, `Install-Skills.ps1`, npm (`engine-strict` in `.npmrc`) and the tests. Search for more readers. The range is written in one place, `package.json`; the others read it.
- The start line and the installer's line name both versions in words a stranger understands, not `||`.
- `scripts/Test-Node.ps1` works on Node 24 (it names the test files instead of the folder).
- CI: a third job runs the whole `verify:full` on Ubuntu with Node 24 on every PR, with the fast path of the other two and a name of its own; the two existing check names stay as they are. Windows with Node 24 runs by hand (`workflow_dispatch`), for the time before a release.
- `first-run.yml`: `node floor` expects the new line on 18 and 22, and on 24 no longer refuses; the packed braid's first run is walked on 24 once per run too, on Ubuntu.
- `AGENTS.md`: only the version range in "Project facts". `BRAID.md` stays as it is.
- Docs that name the version: README, `docs/getting-started.md`, `docs/cli.md`, `docs/development.md`, `docs/decisions.md` (the decision with its reason). They say which versions run braid (24 and 26) and which one braid is developed on (26).

## Already decided

- The user, 2026-12-24 (smooth-tiger-f3ac): "A. Node 24 and 26 (recommended)", for the end user's convenience: 24 on Ubuntu for every change, 24 on Windows before a release, so that no change waits for a second Windows run. The step before the release is 0102's (Release candidate).
- Working on braid itself stays on 26: the Volta pin, the toolchain download and `release.yml` don't change. `Install-NodeToolchain.ps1` changes only if the installer needs it on 24; report.md says which.
- The published build is one: built on 26, run on both.
- The changes to `AGENTS.md` and CI are listed for the user at the final PR. Making the new check a required one (GitHub's setting, `ci.checks` in `BRAID.md`) is the user's choice, asked there; until then the coordinator reads the new job by hand before every merge.
- Independent of 0100/D (braid doctor and the checks before a start) and of #706.

## Out of scope

- What a user does when braid is missing under a project's own Node.js version: 0100/F (Docs).
- Node 22, 25 and 27. T3's own Node.js version. Publishing.

## Plan

- Floor: **24.22.0** (the coordinator's decision after the PM's crunchy-pillow-4i68). No install rule is given up, no guard and no workaround is built. What rules out each lower one:
  - Up to 24.20.0 on Windows, `rmSync` does not retry `EPERM` and waits a thousandth of the delay, so a folder busy for a moment fails at once; `braid clean` relies on the retries. Measured: `test/readiness.test.ts`'s cleanup failed on 24.15.0 and 24.20.0 and passed on 24.24.0; the cause is read from `RmSync` in Node's `src/node_file.cc`. Fixed in 24.21.0.
  - 24.21.0 can throw while wording a failed `rmSync` on a path the system's code page can't hold (inferred from the source). Fixed in 24.22.0 ([nodejs/node#61233](https://github.com/nodejs/node/pull/61233)), which also removes read-only files on Windows ([nodejs/node#64453](https://github.com/nodejs/node/pull/64453)).
  - 24.18 and 24.19 ship npm 11.16.0 and 11.17.0, which stop `npm ci` with ESTRICTALLOWSCRIPTS over the macOS-only optional `fsevents` (measured on 24.18.0; fixed in npm 11.18.0, [npm/cli#9602](https://github.com/npm/cli/pull/9602)).
  - 24.15 to 24.17 ship npm 11.12.1 or 11.13.0, which don't know `strict-allow-scripts` and `allow-remote` (measured on 24.15.0; inferred for 24.16 and 24.17 from the npm they ship).
  - Older: a recursive `cpSync` to a non-ASCII path on Windows copies nothing before 24.15.0 ([nodejs/node#61878](https://github.com/nodejs/node/issues/61878)), `rmSync` ends the process there before 24.13.1 ([nodejs/node#58759](https://github.com/nodejs/node/issues/58759)), and `import.meta.main` came in 24.2.0.
- `engines`: `>=24.22.0 <25 || >=26.13.0 <27`, read by `src/node-check.ts`, `Install-Skills.ps1`, `Install-NodeToolchain.ps1` and npm. Both lines in words: "24 (24.22.0 or newer) or 26 (26.13.0 or newer)".
- Verify on 24: the toolchain selection stays on 26 by default; `BRAID_NODE_LINE=24` takes a supported 24 from `PATH` or stops, so a job can't run on another Node.js unnoticed.
- CI: the `verify` job gets a `node` dimension (26, 24); Windows on 24 only on `workflow_dispatch`.
- Proofs before the merge from a throwaway branch `tmp/0100-H-…` with a temporary trigger and matrix.

## Completion

- [x] On Node 24 the whole `verify:full` passes on Ubuntu and Windows: Node tests, Pester, the package check
  Proof: the new Ubuntu job on the PR and one hand-started Windows run on the same code, both on 24, with their test counts next to those on 26; a skipped suite is named with why. It fails when a job runs on another Node.js: each log prints the version.
- [x] The floor is the lowest 24.x that works, with the reason in this brief
  Proof: one full run on Ubuntu with exactly the floor version, and what rules out a lower one: the feature and the version it came in, or a failing run.
- [x] `braid` and `Install-Skills.ps1` accept and refuse the same versions, with a line that names both
  Proof: tests on both with 22, just under the floor, the floor, 25, 26.12.9, 26.13.0 and 27; the `node floor` jobs show the line on 18 and 22.
- [x] The packed braid goes from an empty folder to a planned braid on Node 24
  Proof: the first run on Ubuntu with 24, green on the PR; before the change it stops with 0100/C's line.
- [x] Today's checks on 26 are unchanged
  Proof: both `verify` jobs keep their names and steps, and pass on the PR.
- [x] report.md has the release step for 0102 (Release candidate): how to start the Windows run with 24, and what must be green
  Proof: the text in report.md, and the hand-started run it was tried with.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes, and CI is green on the final code
  Proof: the gate's output in report.md's Verified section and the CI run linked there.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
