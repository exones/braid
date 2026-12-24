---
id: '0192/B'
title: "CI runs the test suites; this computer runs the type check"
status: Planned
labels: ["kind:task", "tier:L", "ask:process"]
dependencies: []
order: 20
---

## Goal

In this repository, GitHub's CI runs the test suites and this computer doesn't. An agent runs the type check locally, and while writing at most the one test file it works on. `BRAID.md` says so, and every doc of this repository that repeats the old rule agrees.

Expected size: about 40 changed lines in 6 to 8 Markdown files, no code.

## Start here

- `BRAID.md`: `gate.worker`, and the lines on the gate, the test picker, CI and `npm run verify:full`.
- `docs/development.md`: "The gates", "Which tests the quick gate runs" and "Contributing".
- `AGENTS.md`, the `BRAID.md` line under "Project facts"; `README.md`, the last lines; `docs/getting-started.md`, "Two gates".
- `docs/decisions.md`: D0087.1, D0087.2, D0123.1, D-gate-slots, D0192.1, and how a decision is numbered and logged.
- `.agents/skills/braid-worker/SKILL.md` and `.agents/skills/braid-reviewer/SKILL.md`, "Work": what they say about tests and gates, to compare, not to change.

## Change

- `BRAID.md`:
  - `gate.worker: npm run typecheck`. So "The worker gate from BRAID.md passes" stays true for every item and `braid accept` needs no exception.
  - The rule, short: workers, reviewers and live checkers run no test suite and no chosen set of test files on this computer. While writing, a worker may run the one test file it works on, one at a time, through `braid gate -- npm run test -- test/<file>` (check the exact command; in PowerShell every `--` is written `'--'`). CI runs the full suite: open a draft PR early, push, read the result (`gh pr checks`, the failed job's log), and batch fixes, since a run takes about 20 to 35 minutes.
  - Unchanged and still said: nothing merges before both CI checks are green on the final code; live checks; `npm run verify:full` locally only at the user's request. A speed measurement, or a fault that shows only on this computer, needs a quiet moment agreed with the PM.
  - The lines on the test picker and the quick gate as a worker's duty go.
- The docs that repeat the old rule: `docs/development.md`, `AGENTS.md`, `README.md`, `docs/getting-started.md`, and any other a search finds (`npm run verify`, "quick gate", "worker gate", "test picker"). `npm run verify`, `-List` and `-Tests` still exist and are still described, as tools a person may use, no longer as what a worker runs.
- `docs/decisions.md`: a new row D0192.2, with the older rows it changes (D0087.1, D0087.2, D0123.1) marked the way this file marks changed rows, and the dated line in `docs/decisions-history.md`.

## Already decided

- The user, 2026-12-23: "For those tests, can we trust CI for that? Because we can just trigger CI", then "Ci rule yes" to the PM's proposal: "agents would use CI for test suites, and run locally only the type check and the one test file they're working on, one at a time and at low priority". A permanent rule for this repository, binding. This is also the user's request to edit `BRAID.md` and `AGENTS.md`.
- Only this repository's rule changes, not the generic skills. Where a skill's text contradicts it, the report says which file and line, and what; the coordinator tells the PM.
- 0192/A (The skills run gates under a slot and stop only their own processes) stays as it is: its text sends whatever `BRAID.md` names as the gate through `braid gate`, which fits.
- Low priority and fewer files at once are 0192/C (Local test runs give way to other work): don't promise them here as built.
- The stop on local tests (the user, 2026-12-23) still holds, the single test file included, until the PM says `Tests allowed again`. This strand needs no local test: CI is enough.
- `BRAID.md` is read by tests and by `braid` itself: the front matter keeps its format.

## Out of scope

- `.agents/skills/`, `src/`, `scripts/`, `package.json`, the CI workflow, the test picker itself.
- Any other project's `BRAID.md`.

## Failure modes

- A worker reads the type check as the only proof and hands over untested work: the text says CI's full suite on the final code is the proof, and that nothing merges without it.
- Two texts disagree, and an agent follows the old one: the search in the second box finds no text left that tells an agent to run a suite or a set of tests locally.
- A test that parses the repository's `BRAID.md` fails on the new gate: CI shows it.

## Plan

1. `BRAID.md`: the gate becomes the type check; four short lines replace the four on the picker, the gates and `verify:full`.
2. The docs a search finds: AGENTS.md, README.md, docs/development.md, getting-started, cli, roadmap.
3. D0192.2, the former rows of D0087.1, D0087.2 and D0123.1, and the dated line.
4. The type check through `braid gate`; no local test. CI is the test proof.
5. Compare the skills with the rule and list the contradictions in report.md.

## Completion

- [x] `BRAID.md` names the type check as `gate.worker` and holds the rule for workers, reviewers and live checkers, with what stays unchanged
  Proof: the diff; `braid gate` in the checkout runs the type check and exits 0 (this is not a test run).
- [x] No text in this repository's own docs still tells an agent to run a test suite or a chosen set of test files locally
  Proof: the search and its remaining hits, each explained, in report.md.
- [x] Every place where a skill's text contradicts the rule is named, with the file, the line and what it says, or report.md says there is none
  Proof: the list in report.md; the skills read are named.
- [x] A decision row and its dated line record the rule, its reason and the rows it changes
  Proof: the diff of `docs/decisions.md` and `docs/decisions-history.md`.
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The worker gate from BRAID.md passes
  Proof: the type check's exit code in report.md's Verified section; CI's full suite on the PR's head is the test proof.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.
