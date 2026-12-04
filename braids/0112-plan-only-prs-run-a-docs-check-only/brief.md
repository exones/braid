---
id: '0112'
title: "Plan-only PRs run a docs check only"
status: To Do
labels: ["kind:story", "tier:S", "sprinter"]
dependencies: []
delivery: epic
---

## Goal

A plan-only change (every file under `braids/` or `epics/`: briefs, plans, logs, reports) gets a quick docs check instead of the full gate, locally and in CI, so starting a braid is fast and a broken link in a plan is still caught. The user, 2026-12-03: "avoid CI and full local gate because plan is only a doc, so only a limited doc gate on the plan itself can run, like to see that it doesn't have any broken links, and that's it".

Expected size: about 60 to 120 lines in 5 to 7 files.

## Cause

- CI already skips the heavy steps for these PRs (D58, the "Decide fast path" step in `.github/workflows/ci.yml`). Measured: the planning PRs #437 (plan 0104) and #417 (plan 0089) passed both `verify` checks in 11 to 23 seconds. But that path checks nothing at all: no `braid check`, no link check, so a broken link or a bad brief in a plan is found only by the next full run.
- Locally, the braid skill's planning steps don't say that a plan-only commit needs no gate, so a coordinator may run `npm run verify` (several minutes) on it.

## Start here

- `.github/workflows/ci.yml`: the header comment (braid branches get no push run, D71; push to `main` ignores `braids/` and `epics/`) and the "Decide fast path" step with its `skip` output. Every later step is `if: steps.fast.outputs.skip != 'true'`.
- `scripts/Test-DocsGate.ps1` and `scripts/check-markdown-links.mjs`: the existing link check (remark-validate-links, options in `.remarkrc.mjs`, exclusions in `scripts/markdown-link-exclusions.json`). The .mjs already takes a list of files.
- `docs/decisions.md`: D58 and the Numbering paragraph at the top.
- `.agents/skills/braid/SKILL.md`, "Plan" steps 6 and 7 (the amend and squash commits of a plan).
- `docs/development.md`, the CI paragraph (about line 70): it doesn't mention the PR fast path yet.

## Change

- `.github/workflows/ci.yml`: when the fast path is taken, run a light docs check instead of nothing: `braid check` (every brief, as the CLI does) and the relative-link check on the changed Markdown files only (the PR diff against its base). Keep it light: Node setup and only what the check needs; measure whether a full `npm ci` is acceptable or a narrower install or running `src/cli.ts` directly under Node 26 is better. Target: each job under about 2 minutes. Same job names, still reporting success or failure; every other path (code changes, push to `main`, any error while deciding) runs exactly as today.
- Shared: the `verify (ubuntu-latest)` and `verify (windows-latest)` checks, required on every PR and read by `braid accept`, `braid wait` and branch protection (BRAID.md `ci`).
- `.agents/skills/braid/SKILL.md`: one or two lines at the plan commit steps: a commit or PR that changes only `braids/` needs only `braid check` (and the link check command, if you add one), never the gate.
- Docs: `docs/development.md` (the CI paragraph, including the fast path and its docs check), the D58 row or a new `D0112.1` row in `docs/decisions.md` per its Numbering paragraph (with its decision-log line in `docs/decisions-history.md`), and `docs/cli.md` only if a command changes.

## Already decided

- The required checks keep their names and always report; no `paths-ignore` on `pull_request` (a skipped required check blocks the merge forever).
- The decision rule of D58 stays (whole PR diff under `braids/`/`epics/`, or the commits since the previous green head); only what the fast path runs changes.
- No special case in braid's merge or accept code: a green docs-only run is a green `ci` check like any other.
- The skill edit is asked for by the user in this item; the user merges the PR.

## Out of scope

- Push runs on `main`, the release workflow, the full suite's content and duration.
- Changing what `braid check` or the full docs gate checks.

## Completion

- [x] A PR whose changes are all under `braids/` runs only the docs check, and both required checks pass quickly
  Proof: a commit on this PR's branch that touches only a `braids/` file (after the CI change is on the branch); the run links and both job durations in report.md, with the step list showing the docs check ran and `npm run verify:full` did not.
- [x] The docs check fails on a broken link
  Proof: a local run of the CI's docs-check command on a `braids/` file with a broken relative link exits non-zero and names it (output in the log), and passes once fixed.
- [x] Any other change still runs the full suite
  Proof: a commit on this PR touching a file outside `braids/` (the workflow itself counts); the run links and durations in report.md, showing `npm run verify:full` ran on both systems.
- [x] The braid skill tells the coordinator a plan-only commit or PR needs only `braid check` and the link check, never the gate
  Proof: the diff of `.agents/skills/braid/SKILL.md` (one or two lines).
- [x] Docs from BRAID.md `docs` that this change makes untrue are updated, or report.md says none are affected
  Proof: report.md lists each doc checked as updated or unchanged.
- [x] The gate command from BRAID.md passes
  Proof: the full CI run on this PR's last code commit (`npm run verify:full` on both systems, which includes the gate), its links and test counts in report.md's Verified section; locally the worker runs only the targeted checks for what it changed.
- [x] report.md written: what changed, why, validation, anything open, with the Impact, Verified and Assumed or not checked sections
  Proof: report.md in the PR.

## Plan

- New `scripts/Test-PlanDocs.ps1` (-Base/-Head): `braid check` from the compiled CLI plus `scripts/check-markdown-links.mjs` on the changed `braids/`/`epics/` Markdown; exits 1 and names each problem. No new check code.
- `ci.yml` fast path: three steps gated on `skip == 'true'` (setup-node with npm cache, `npm ci`, `tsc` then the script); the full-suite steps stay as they are. `src/cli.ts` can't run directly under Node 26 here (type syntax unsupported), so tsc builds the CLI; vite and the web build are left out.
- Skill: one sentence at Plan step 6. Docs: `docs/development.md`, D0112.1 in `docs/decisions.md` and its history line.
