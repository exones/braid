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

- `package.json` `engines`: Node 24 from its floor up to 25, or 26.13.0 up to 27. 25 stays out. The floor is 24.11.0 (inferred: the first long-term release of 24; check it on nodejs.org) when the full run passes there once, else 24.24.0, the version already proven.
- Shared: the `engines` range, read by `src/node-check.ts`, `Install-Skills.ps1`, npm (`engine-strict` in `.npmrc`) and the tests. Search for more readers.
- The start line and the installer's line name both versions in words a stranger understands, not `||`.
- `scripts/Test-Node.ps1` works on Node 24 (it names the test files instead of the folder).
- CI: a third job runs the whole `verify:full` on Ubuntu with Node 24 on every PR, with the fast path of the other two and a name of its own; the two existing check names stay as they are. Windows with Node 24 runs by hand (`workflow_dispatch`), for the time before a release.
- `first-run.yml`: `node floor` expects the new line on 18 and 22, and on 24 no longer refuses; the packed braid's first run is walked on 24 once per run too, on Ubuntu.
- `BRAID.md` `ci.checks`: add the new check. `AGENTS.md`: only the version range in "Project facts".
- Docs that name the version: README, `docs/getting-started.md`, `docs/cli.md`, `docs/development.md`, `docs/decisions.md` (the decision with its reason).

## Already decided

- The user, 2026-12-24 (smooth-tiger-f3ac): "A. Node 24 and 26 (recommended)", for the end user's convenience: 24 on Ubuntu for every change, 24 on Windows before a release, so that no change waits for a second Windows run. The step before the release is 0102's (Release candidate).
- Working on braid itself stays on 26: the Volta pin, the toolchain download and `release.yml` don't change. `Install-NodeToolchain.ps1` changes only if the installer needs it on 24; report.md says which.
- The published build is one: built on 26, run on both.
- The changes to `BRAID.md`, `AGENTS.md` and CI are listed for the user at the final PR.
- Independent of 0100/D (braid doctor and the checks before a start) and of #706.

## Out of scope

- Node 22, 25 and 27. T3's own Node.js version. Publishing.

## Completion

- [ ] On Node 24 the whole `verify:full` passes on Ubuntu and Windows: Node tests, Pester, the package check
  Proof: the new Ubuntu job on the PR and one hand-started Windows run on the same code, both on 24, with their test counts next to those on 26; a skipped suite is named with why. It fails when a job runs on another Node.js: each log prints the version.
- [ ] The floor works, not only the newest 24
  Proof: one full run on Ubuntu with exactly the floor version.
- [ ] `braid` and `Install-Skills.ps1` accept and refuse the same versions, with a line that names both
  Proof: tests on both with 22, just under the floor, the floor, 25, 26.12.9, 26.13.0 and 27; the `node floor` jobs show the line on 18 and 22.
- [ ] The packed braid goes from an empty folder to a planned braid on Node 24
  Proof: the first run on Ubuntu with 24, green on the PR; before the change it stops with 0100/C's line.
- [ ] Open PRs without the new check are not stuck by surprise
  Proof: report.md says what `braid accept` does with a PR whose last run is older than the new job, from the code, and what to do about it.
- [ ] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [ ] The worker gate from BRAID.md passes, and CI is green on the final code
  Proof: the gate's output in report.md's Verified section and the CI run linked there.
- [ ] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
