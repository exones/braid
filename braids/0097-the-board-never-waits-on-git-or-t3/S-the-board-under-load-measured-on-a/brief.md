---
id: '0097/S'
title: "The board under load, measured on a GitHub runner"
status: Planned
labels: ["kind:task", "tier:M", "experiment"]
dependencies: ['0097/D']
order: 52
---

## Goal

The user and the PM learn whether 0097/D (The board's event loop never blocks) makes the board answer faster or slower while the machine is busy, without a heavy run on the user's computer: one workflow run on a GitHub runner compares the board without and with 0097/D on made-up data. The user chose this on 2026-12-24 (tiny-otter-i79b). It decides whether 0097/D may go into `main`. It says nothing about the times on the user's real data.

Expected size: about 500 lines in 7 files, all under this item's `run/` folder and the report. No product code.

## Start here

- `../D-the-board-s-event-loop-never-blocks/run/`: the finished tools of 0097/D. `load.mjs` runs one side under load, `board.mjs` serves an isolated board with stubbed `t3` and `gh`, `probe.mjs` asks the pages every 2 s, `sum.mjs` prints the result, `setup.mjs` makes the work folder, `prepare.mjs` copies the real projects' data (this last one is what made-up data replaces). `results.md` holds the runs so far and the rule for the verdict.
- 0097/D's report.md: what each instrument measures, the readiness table, and what was wrong with the early runs.
- `.github/workflows/ci.yml`: how a Windows runner is set up for this repository.

## Change

- **Sides.** A is 8c34ba2735dc6a703bb3694afd6e5cffadc75b8b (0097's branch without 0097/D, in #778's history), B is 326a163cebe4b453ba38fd36dd80d8d92fdf2968 (the same with 0097/D). Check first with `git diff A B` that they differ in 0097/D's work only, and name every other difference in report.md.
- **Data.** A script makes it from a fixed seed, the same for both sides: several projects with local bare origins, and in each many braids, strands, branches, record requests, recorded threads and PRs. Choose the sizes from what this public repository itself holds (`braids/`, its branches, its record branch) and write them into report.md. Nothing is copied from a real `.braid` folder, a T3 database or another project. `gh` and T3 answer from made-up files after a fixed delay, the same on both sides: on the runner nothing asks the real GitHub or T3.
- **Workflow.** A temporary workflow file on a throwaway branch (`tmp/0097-S-load`), started by the push to that branch, on `windows-latest`, with read rights only and no secrets. All runs that are compared are in one job, so they share one machine. It is never merged; its text is kept under `run/` for a later repeat.
- **Runs.** First a short one (about 5 minutes) that shows the tools work, then the known bad case (a deliberate 2 s blocking step that the probe must see). Then A, B, A, B, each 4 minutes of settling and 15 minutes measured, beside three gates (`npm run verify` in three checkouts), as `load.mjs` does it. If the job can't end within 6 hours, or three gates starve a runner's few cores so far that the probe gets too few answers to judge, stop with a proposal.
- **Verdict**, by the rule in 0097/D's `results.md`, fixed before the first full run: a value of B is better or worse only when both of B's runs lie outside both of A's by more than A's two differ from each other; otherwise "can't decide". It is given for the loop's p99 and for the p99 of `/`, `/api/projects`, `/api/all` and `/api/metrics`. The spread, the refreshes seen and the load per run stand beside it.
- report.md says how to repeat it for other commits, since 0097/E (The board answers at once after a start and on a refused action) needs the same run.

## Already decided

- The user, 2026-12-24 (tiny-otter-i79b): measure on a GitHub runner now, with made-up data. The agreed box in 0097's brief has its new words from the PM (quick-robot-cp2y): with 0097/D none of the five values is worse and at least one is better. If nothing is worse and nothing is clearly better, the box stays open and the coordinator asks the PM.
- The PM, 2026-12-24: the old limits (200 ms for the loop, 1 s for the pages, each at p99, on a copy of the real data on the user's computer) stay as a named later check that holds nothing back. report.md names it under "For later items".
- The user, 2026-12-23: no load run on the user's computer. That holds for trying these tools too.
- A result is a result: worse or "can't decide" is reported as it is, and no run is repeated until it fits. A run that broke off is named with its reason.

## Out of scope

- Any change to the product, to `ci.yml` or to the repository's settings.
- The first minute after a board's start (0097/E), and times on the user's real data.

## Completion

- [ ] The comparison ran on one runner in one job, on the same made-up data, and the readiness tables of both sides match
  Proof: the workflow run's link; the tables in report.md hold the commits, the data's sizes and seed, the runner's cores and memory, the gates running, the refreshes seen and the stubs' delays. A side whose row differs gives no verdict.
- [ ] The tools can show a bad board
  Proof: the run with the deliberate 2 s blocking step, on the same runner: the probe's slowest answers and the loop's maximum show it.
- [ ] report.md gives a verdict (better, worse or can't decide) for the loop's p99 and for each of the four paths' p99, with both runs of each side
  Proof: `sum.mjs`'s output of all runs under `run/`, and the raw rows kept with the workflow run (or under `run/` where small).
- [ ] Nothing private is in the data, the logs or the workflow, and the workflow has no secret and only read rights
  Proof: report.md names where each kind of data comes from; the workflow's text under `run/`.
- [ ] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [ ] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.

## Plan

- `run/data.mjs` (made-up data, fixed seed), `run/stub.cs` (stub `gh` and `t3` exe), `run/board.mjs`, `run/load.mjs` and `run/sum.mjs` adapted from 0097/D's, `run/load.yml` (the workflow; D's `probe.mjs`, `setup.mjs` side and gates, and gate list are used as they are).
- The board runs the build's own `gh` and `t3` runners against the stubs, so their processes start as on a real board (0097/D starts them in a worker thread); no T3 sign-in.
- Branch `tmp/0097-S-load`: push `MODE: trial`, then `bad`, then `full`. One run ends my turn; the coordinator wakes me.
- Before `full`: the verdict rule and the readiness table in report.md.
